package main

import (
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"
)

//go:embed all:web
var embeddedWeb embed.FS

var (
	dataMu     sync.RWMutex
	appVersion = "1.0.0"
)

type Server struct {
	dataDir       string
	quotesPath    string
	standardsPath string
	partCachePath string
	apiConfigPath string
	lookupClient  *PartLookupClient
}

func main() {
	_ = mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".mjs", "text/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".css", "text/css; charset=utf-8")
	_ = mime.AddExtensionType(".svg", "image/svg+xml")
	_ = mime.AddExtensionType(".json", "application/json; charset=utf-8")
	_ = mime.AddExtensionType(".wasm", "application/wasm")

	portFlag := flag.Int("port", 0, "Local port to bind (0 = automatic)")
	noBrowser := flag.Bool("no-browser", false, "Do not automatically launch desktop window")
	dataDirFlag := flag.String("data-dir", "", "Optional custom data directory (defaults to ./cyient-quote-data next to executable)")
	flag.Parse()

	baseDir := *dataDirFlag
	if baseDir == "" {
		exePath, err := os.Executable()
		if err != nil {
			exePath = "."
		}
		baseDir = filepath.Join(filepath.Dir(exePath), "cyient-quote-data")
	}

	if err := os.MkdirAll(baseDir, 0o755); err != nil {
		log.Fatalf("failed to create data directory %s: %v", baseDir, err)
	}

	srv := &Server{
		dataDir:       baseDir,
		quotesPath:    filepath.Join(baseDir, "quotes.json"),
		standardsPath: filepath.Join(baseDir, "standards.json"),
		partCachePath: filepath.Join(baseDir, "part-cache.json"),
		apiConfigPath: filepath.Join(baseDir, "api-config.json"),
		lookupClient:  newPartLookupClient(),
	}

	webFS, err := fs.Sub(embeddedWeb, "web")
	if err != nil {
		log.Fatalf("embedded web bundle missing: %v", err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", srv.handleHealth)
	mux.HandleFunc("/api/quotes", srv.jsonFileHandler(srv.quotesPath, "[]"))
	mux.HandleFunc("/api/standards", srv.jsonFileHandler(srv.standardsPath, "null"))
	mux.HandleFunc("/api/part-cache", srv.jsonFileHandler(srv.partCachePath, "{}"))
	mux.HandleFunc("/api/api-config", srv.jsonFileHandler(srv.apiConfigPath, "{}"))
	mux.HandleFunc("/api/parts/lookup", srv.handlePartsLookup)
	mux.HandleFunc("/api/parts/test-connection", srv.handleTestConnection)
	mux.HandleFunc("/api/open-data-dir", srv.handleOpenDataDir)
	mux.Handle("/", spaFileServer(webFS))

	addr := fmt.Sprintf("127.0.0.1:%d", *portFlag)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatalf("failed to listen on %s: %v", addr, err)
	}

	actualURL := fmt.Sprintf("http://%s", ln.Addr().String())
	log.Printf("Cyient DLM Labor Quoting Tool v%s", appVersion)
	log.Printf("URL: %s | Data Folder: %s", actualURL, srv.dataDir)

	httpServer := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 15 * time.Second,
	}

	go func() {
		if err := httpServer.Serve(ln); err != nil && err != http.ErrServerClosed {
			log.Fatalf("http server error: %v", err)
		}
	}()

	var appCmdDone chan struct{}
	if !*noBrowser {
		startTime := time.Now()
		if cmd, trackExit := openAppWindow(actualURL, srv.dataDir); trackExit && cmd != nil {
			appCmdDone = make(chan struct{})
			go func() {
				_ = cmd.Wait()
				if time.Since(startTime) > 3*time.Second {
					close(appCmdDone)
				}
			}()
		}
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)

	select {
	case <-sigCh:
	case <-appCmdDone:
	}
}

func spaFileServer(root fs.FS) http.Handler {
	fileServer := http.FileServer(http.FS(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		clean := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if clean != "" && clean != "." {
			if f, err := root.Open(clean); err == nil {
				stat, statErr := f.Stat()
				_ = f.Close()
				if statErr == nil && !stat.IsDir() {
					switch strings.ToLower(path.Ext(clean)) {
					case ".js", ".mjs":
						w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
					case ".css":
						w.Header().Set("Content-Type", "text/css; charset=utf-8")
					case ".svg":
						w.Header().Set("Content-Type", "image/svg+xml")
					}
					fileServer.ServeHTTP(w, r)
					return
				}
			}
			if strings.HasPrefix(clean, "assets/") || path.Ext(clean) != "" {
				http.NotFound(w, r)
				return
			}
		}
		data, err := fs.ReadFile(root, "index.html")
		if err != nil {
			http.Error(w, "index.html not found", http.StatusNotFound)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(data)
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"version": appVersion,
		"dataDir": s.dataDir,
	})
}

func (s *Server) jsonFileHandler(filePath string, emptyFallback string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet:
			dataMu.RLock()
			raw, err := os.ReadFile(filePath)
			dataMu.RUnlock()
			if err != nil {
				if os.IsNotExist(err) {
					w.Header().Set("Content-Type", "application/json; charset=utf-8")
					_, _ = w.Write([]byte(emptyFallback))
					return
				}
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			_, _ = w.Write(raw)

		case http.MethodPut, http.MethodPost:
			body, err := io.ReadAll(io.LimitReader(r.Body, 50<<20))
			if err != nil {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
				return
			}
			if !json.Valid(body) {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid JSON payload"})
				return
			}
			dataMu.Lock()
			tmp := filePath + ".tmp"
			err = os.WriteFile(tmp, body, 0o644)
			if err == nil {
				err = os.Rename(tmp, filePath)
			}
			dataMu.Unlock()
			if err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"saved": true})

		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	}
}

func (s *Server) loadApiConfig() ApiConfig {
	dataMu.RLock()
	raw, err := os.ReadFile(s.apiConfigPath)
	dataMu.RUnlock()
	var cfg ApiConfig
	if err == nil {
		_ = json.Unmarshal(raw, &cfg)
	}
	return cfg
}

func (s *Server) loadPartCache() map[string]PartCacheEntry {
	dataMu.RLock()
	raw, err := os.ReadFile(s.partCachePath)
	dataMu.RUnlock()
	cache := make(map[string]PartCacheEntry)
	if err == nil {
		_ = json.Unmarshal(raw, &cache)
	}
	return cache
}

func (s *Server) savePartCache(cache map[string]PartCacheEntry) {
	b, err := json.MarshalIndent(cache, "", "  ")
	if err != nil {
		return
	}
	dataMu.Lock()
	tmp := s.partCachePath + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err == nil {
		_ = os.Rename(tmp, s.partCachePath)
	}
	dataMu.Unlock()
}

func (s *Server) handlePartsLookup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		Mpns         []string `json:"mpns"`
		ForceRefresh bool     `json:"forceRefresh"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 5<<20)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	cfg := s.loadApiConfig()
	cache := s.loadPartCache()
	results := make([]LookupResult, 0, len(req.Mpns))
	cacheDirty := false

	for i, rawMpn := range req.Mpns {
		mpn := strings.TrimSpace(rawMpn)
		if mpn == "" {
			continue
		}
		norm := normalizeMpnGo(mpn)
		if !req.ForceRefresh {
			if hit, ok := cache[norm]; ok {
				results = append(results, LookupResult{
					Mpn:           mpn,
					Found:         true,
					Source:        "cache",
					Manufacturer:  hit.Manufacturer,
					Description:   hit.Description,
					PackageCase:   hit.PackageCase,
					MountingType:  hit.MountingType,
					Category:      hit.Category,
					PinCount:      hit.PinCount,
					XrayFlag:      hit.XrayFlag,
					FinePitchFlag: hit.FinePitchFlag,
					DatasheetURL:  hit.DatasheetURL,
					ProductURL:    hit.ProductURL,
				})
				continue
			}
		}

		if i > 0 {
			time.Sleep(250 * time.Millisecond)
		}
		res := s.lookupClient.LookupSingle(mpn, cfg)
		results = append(results, res)

		if res.Found && norm != "" {
			cache[norm] = PartCacheEntry{
				NormalizedMpn: norm,
				Mpn:           mpn,
				Manufacturer:  res.Manufacturer,
				Description:   res.Description,
				PackageCase:   res.PackageCase,
				MountingType:  res.MountingType,
				Category:      res.Category,
				PinCount:      res.PinCount,
				XrayFlag:      res.XrayFlag,
				FinePitchFlag: res.FinePitchFlag,
				Source:        res.Source,
				DatasheetURL:  res.DatasheetURL,
				ProductURL:    res.ProductURL,
				UpdatedAt:     time.Now().UTC().Format(time.RFC3339),
			}
			cacheDirty = true
		}
	}

	if cacheDirty {
		s.savePartCache(cache)
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"results": results,
	})
}

func (s *Server) handleTestConnection(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		Provider string     `json:"provider"`
		Config   *ApiConfig `json:"config"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	cfg := s.loadApiConfig()
	if req.Config != nil {
		cfg = *req.Config
	}
	ok, msg := s.lookupClient.TestConnection(req.Provider, cfg)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       ok,
		"provider": req.Provider,
		"message":  msg,
	})
}

func (s *Server) handleOpenDataDir(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if err := openNativePath(s.dataDir); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"opened": true})
}
