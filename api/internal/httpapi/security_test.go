package httpapi

import (
	"net/http"
	"testing"
)

// Заголовки безопасности есть на любом ответе: успешном, 401, 404, служебном
// /healthz (здесь — 503 от закрытого пула). HSTS — только если включён.
func TestSecurityHeaders(t *testing.T) {
	pool := closedPool(t)
	for _, tc := range []struct {
		name string
		hsts bool
	}{
		{"development", false},
		{"production", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h, err := NewRouter(discardLogger, pool, Options{HSTS: tc.hsts})
			if err != nil {
				t.Fatal(err)
			}
			for _, req := range []struct{ method, path string }{
				{http.MethodGet, healthzPath},
				{http.MethodGet, "/api/v1/me"},          // 401
				{http.MethodGet, "/api/v1/nowhere"},     // 404
				{http.MethodPost, "/api/v1/currencies"}, // 405
			} {
				rec := do(t, h, req.method, req.path)
				want := map[string]string{
					"Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
					"X-Content-Type-Options":  "nosniff",
					"Referrer-Policy":         "no-referrer",
					"Cache-Control":           "no-store",
				}
				if tc.hsts {
					want["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
				}
				for name, value := range want {
					if got := rec.Header().Get(name); got != value {
						t.Errorf("%s %s: %s = %q, ожидался %q", req.method, req.path, name, got, value)
					}
				}
				if !tc.hsts && rec.Header().Get("Strict-Transport-Security") != "" {
					t.Errorf("%s %s: HSTS вне production", req.method, req.path)
				}
			}
		})
	}
}
