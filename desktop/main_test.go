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
		"index.html":        {Data: []byte("<!doctype html><title>App</title>")},
		"assets/index.js":   {Data: []byte("console.log('ok');")},
		"assets/index.css":  {Data: []byte("body { color: #000; }")},
		"assets/logo.svg":   {Data: []byte("<svg></svg>")},
	}

	handler := spaFileServer(mockFS)

	tests := []struct {
		name        string
		url         string
		wantStatus  int
		wantType    string
		wantBody    string
		notBodyPart string
	}{
		{
			name:       "root serves index.html",
			url:        "/",
			wantStatus: http.StatusOK,
			wantType:   "text/html",
			wantBody:   "<!doctype html><title>App</title>",
		},
		{
			name:        "js asset serves js with text/javascript content type",
			url:         "/assets/index.js",
			wantStatus:  http.StatusOK,
			wantType:    "text/javascript",
			wantBody:    "console.log('ok');",
			notBodyPart: "<!doctype html>",
		},
		{
			name:        "css asset serves css with text/css content type",
			url:         "/assets/index.css",
			wantStatus:  http.StatusOK,
			wantType:    "text/css",
			wantBody:    "body { color: #000; }",
			notBodyPart: "<!doctype html>",
		},
		{
			name:       "missing asset returns 404 instead of index.html",
			url:        "/assets/missing.js",
			wantStatus: http.StatusNotFound,
		},
		{
			name:       "spa route falls back to index.html",
			url:        "/quotes/abc",
			wantStatus: http.StatusOK,
			wantType:   "text/html",
			wantBody:   "<!doctype html><title>App</title>",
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
			if tc.wantBody != "" && body != tc.wantBody {
				t.Fatalf("body = %q, want %q", body, tc.wantBody)
			}
			if tc.notBodyPart != "" && strings.Contains(body, tc.notBodyPart) {
				t.Fatalf("body unexpectedly contained %q", tc.notBodyPart)
			}
		})
	}
}
