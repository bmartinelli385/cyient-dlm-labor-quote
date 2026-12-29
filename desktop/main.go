package main

import (
	"bytes"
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
	"sync/atomic"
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
	onActivity    func()
}

func setupLogging(baseDir string) func() {
	logPath := filepath.Join(baseDir, "server.log")
	flags := os.O_CREATE | os.O_WRONLY | os.O_APPEND
	if info, err := os.Stat(logPath); err == nil && info.Size() > 1<<20 {
		flags = os.O_CREATE | os.O_WRONLY | os.O_TRUNC
	}
	f, err := os.OpenFile(logPath, flags, 0o644)
	if err != nil {
		log.Printf("warning: failed to open log file %s: %v", logPath, err)
		return func() {}
	}
	log.SetOutput(io.MultiWriter(os.Stderr, f))
	log.SetFlags(log.LstdFlags | log.Lmicroseconds)
	return func() {
		_ = f.Close()
	}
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
	closeLog := setupLogging(baseDir)
	defer closeLog()

	var lastActivity atomic.Int64
	lastActivity.Store(time.Now().UnixNano())
	touchActivity := func() {
		lastActivity.Store(time.Now().UnixNano())
	}

	srv := &Server{
		dataDir:       baseDir,
		quotesPath:    filepath.Join(baseDir, "quotes.json"),
		standardsPath: filepath.Join(baseDir, "standards.json"),
		partCachePath: filepath.Join(baseDir, "part-cache.json"),
		apiConfigPath: filepath.Join(baseDir, "api-config.json"),
		lookupClient:  newPartLookupClient(),
		onActivity:    touchActivity,
	}

	webFS, err := fs.Sub(embeddedWeb, "web")
	if err != nil {
		log.Fatalf("embedded web bundle missing: %v", err)
	}

	var embeddedFiles []string
	if walkErr := fs.WalkDir(webFS, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.IsDir() {
			embeddedFiles = append(embeddedFiles, p)
		}
		return nil
	}); walkErr != nil {
		log.Printf("ERROR walking embedded web FS: %v", walkErr)
	} else {
		log.Printf("Embedded web assets (%d files): %s", len(embeddedFiles), strings.Join(embeddedFiles, ", "))
	}
	if _, err := fs.ReadFile(webFS, "index.html"); err != nil {
		log.Printf("ERROR: embedded index.html missing or unreadable: %v", err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", srv.handleHealth)
	mux.HandleFunc("/api/client-error", srv.handleClientError)
	mux.HandleFunc("/api/quotes", srv.jsonFileHandler(srv.quotesPath, "[]"))
	mux.HandleFunc("/api/standards", srv.jsonFileHandler(srv.standardsPath, "null"))
	mux.HandleFunc("/api/part-cache", srv.jsonFileHandler(srv.partCachePath, "{}"))
	mux.HandleFunc("/api/api-config", srv.jsonFileHandler(srv.apiConfigPath, "{}"))
	mux.HandleFunc("/api/parts/lookup", srv.handlePartsLookup)
	mux.HandleFunc("/api/parts/test-connection", srv.handleTestConnection)
	mux.HandleFunc("/api/open-data-dir", srv.handleOpenDataDir)
	mux.Handle("/", spaFileServer(webFS, touchActivity))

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
				elapsed := time.Since(startTime)
				sinceActivity := time.Since(time.Unix(0, lastActivity.Load()))
				log.Printf("Browser process exited after %v (last HTTP activity %v ago)", elapsed.Round(time.Millisecond), sinceActivity.Round(time.Millisecond))
				if elapsed > 5*time.Second && sinceActivity > 3*time.Second {
					close(appCmdDone)
				} else {
					log.Printf("Keeping server alive (browser likely handed off to an existing window or page is still loading)")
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
	log.Printf("Shutting down Cyient DLM Labor Quoting Tool server")
}

func serveIndexHTML(w http.ResponseWriter, root fs.FS) {
	data, err := fs.ReadFile(root, "index.html")
	if err != nil {
		log.Printf("ERROR serving index.html: %v", err)
		http.Error(w, "index.html not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate")
	w.Header().Set("Pragma", "no-cache")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(data)
}

func contentTypeForPath(clean string, data []byte) string {
	ext := strings.ToLower(path.Ext(clean))
	switch ext {
	case ".js", ".mjs":
		return "text/javascript; charset=utf-8"
	case ".css":
		return "text/css; charset=utf-8"
	case ".html", ".htm":
		return "text/html; charset=utf-8"
	case ".svg":
		return "image/svg+xml"
	case ".json":
		return "application/json; charset=utf-8"
	case ".png":
		return "image/png"
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".ico":
		return "image/x-icon"
	case ".woff2":
		return "font/woff2"
	case ".woff":
		return "font/woff"
	case ".wasm":
		return "application/wasm"
	default:
		if ct := mime.TypeByExtension(ext); ct != "" {
			return ct
		}
		return http.DetectContentType(data)
	}
}

func spaFileServer(root fs.FS, onRequest func()) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if onRequest != nil {
			onRequest()
		}
		clean := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if clean == "" || clean == "." || clean == "index.html" {
			serveIndexHTML(w, root)
			return
		}
		if data, err := fs.ReadFile(root, clean); err == nil {
			w.Header().Set("Content-Type", contentTypeForPath(clean, data))
			w.Header().Set("X-Content-Type-Options", "nosniff")
			if strings.HasPrefix(clean, "assets/") {
				w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			} else {
				w.Header().Set("Cache-Control", "no-cache")
			}
			http.ServeContent(w, r, path.Base(clean), time.Time{}, bytes.NewReader(data))
			return
		}
		if strings.HasPrefix(clean, "assets/") || path.Ext(clean) != "" {
			log.Printf("HTTP 404 missing asset: %s", r.URL.Path)
			http.NotFound(w, r)
			return
		}
		serveIndexHTML(w, root)
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	if s.onActivity != nil {
		s.onActivity()
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"version": appVersion,
		"dataDir": s.dataDir,
	})
}

func (s *Server) handleClientError(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if s.onActivity != nil {
		s.onActivity()
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 16<<10))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	var payload struct {
		Message   string `json:"message"`
		Source    string `json:"source"`
		Stack     string `json:"stack"`
		URL       string `json:"url"`
		UserAgent string `json:"userAgent"`
	}
	if err := json.Unmarshal(body, &payload); err == nil && (payload.Message != "" || payload.Source != "" || payload.Stack != "") {
		log.Printf("[CLIENT ERROR] url=%q source=%q message=%q stack=%q ua=%q", payload.URL, payload.Source, payload.Message, payload.Stack, payload.UserAgent)
	} else {
		log.Printf("[CLIENT ERROR] raw=%q", strings.TrimSpace(string(body)))
	}
	writeJSON(w, http.StatusOK, map[string]bool{"logged": true})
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
					w.Header().Set("Cache-Control", "no-store")
					_, _ = w.Write([]byte(emptyFallback))
					return
				}
				writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
				return
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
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
