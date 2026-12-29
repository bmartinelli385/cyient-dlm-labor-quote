package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func TestSpaFileServer(t *testing.T) {
	mockFS := fstest.MapFS{
		"index.html":       {Data: []byte("<!doctype html><title>App</title>")},
		"assets/index.js":  {Data: []byte("console.log('ok');")},
		"assets/index.css": {Data: []byte("body { color: #000; }")},
		"assets/logo.svg":  {Data: []byte("<svg></svg>")},
	}

	handler := spaFileServer(mockFS, nil)

	tests := []struct {
		name        string
		url         string
		wantStatus  int
		wantType    string
		wantCache   string
		wantNosniff bool
		wantBody    string
		notBodyPart string
	}{
		{
			name:        "root serves index.html with no-store",
			url:         "/",
			wantStatus:  http.StatusOK,
			wantType:    "text/html",
			wantCache:   "no-store",
			wantNosniff: true,
			wantBody:    "<!doctype html><title>App</title>",
		},
		{
			name:        "index.html serves directly with no-store and no redirect",
			url:         "/index.html",
			wantStatus:  http.StatusOK,
			wantType:    "text/html",
			wantCache:   "no-store",
			wantNosniff: true,
			wantBody:    "<!doctype html><title>App</title>",
		},
		{
			name:        "js asset serves js with text/javascript content type and immutable cache",
			url:         "/assets/index.js",
			wantStatus:  http.StatusOK,
			wantType:    "text/javascript",
			wantCache:   "immutable",
			wantNosniff: true,
			wantBody:    "console.log('ok');",
			notBodyPart: "<!doctype html>",
		},
		{
			name:        "css asset serves css with text/css content type",
			url:         "/assets/index.css",
			wantStatus:  http.StatusOK,
			wantType:    "text/css",
			wantCache:   "immutable",
			wantNosniff: true,
			wantBody:    "body { color: #000; }",
			notBodyPart: "<!doctype html>",
		},
		{
			name:       "missing asset returns 404 instead of index.html",
			url:        "/assets/missing.js",
			wantStatus: http.StatusNotFound,
		},
		{
			name:        "spa route falls back to index.html with no-store",
			url:         "/quotes/abc",
			wantStatus:  http.StatusOK,
			wantType:    "text/html",
			wantCache:   "no-store",
			wantNosniff: true,
			wantBody:    "<!doctype html><title>App</title>",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tc.url, nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			res := rec.Result()
			defer res.Body.Close()
			bodyBytes, _ := io.ReadAll(res.Body)
			body := string(bodyBytes)

			if res.StatusCode != tc.wantStatus {
				t.Fatalf("status = %d, want %d (body=%q)", res.StatusCode, tc.wantStatus, body)
			}
			if tc.wantType != "" {
				ct := res.Header.Get("Content-Type")
				if !strings.Contains(ct, tc.wantType) {
					t.Fatalf("Content-Type = %q, want substring %q", ct, tc.wantType)
				}
			}
			if tc.wantCache != "" {
				cc := res.Header.Get("Cache-Control")
				if !strings.Contains(cc, tc.wantCache) {
					t.Fatalf("Cache-Control = %q, want substring %q", cc, tc.wantCache)
				}
			}
			if tc.wantNosniff {
				if got := res.Header.Get("X-Content-Type-Options"); got != "nosniff" {
					t.Fatalf("X-Content-Type-Options = %q, want %q", got, "nosniff")
				}
			}
			if tc.wantBody != "" && body != tc.wantBody {
				t.Fatalf("body = %q, want %q", body, tc.wantBody)
			}
			if tc.notBodyPart != "" && strings.Contains(body, tc.notBodyPart) {
				t.Fatalf("body unexpectedly contained %q", tc.notBodyPart)
			}
		})
	}
}

func TestHandleClientError(t *testing.T) {
	srv := &Server{}
	req := httptest.NewRequest(http.MethodPost, "/api/client-error", strings.NewReader(`{"message":"boom","source":"test.js","url":"http://127.0.0.1/"}`))
	rec := httptest.NewRecorder()
	srv.handleClientError(rec, req)

	res := rec.Result()
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want %d", res.StatusCode, http.StatusOK)
	}
	if got := res.Header.Get("Cache-Control"); !strings.Contains(got, "no-store") {
		t.Fatalf("Cache-Control = %q, want substring no-store", got)
	}
}
