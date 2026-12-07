package httpapi

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// brokenBody — тело, чтение которого обрывается (клиент ушёл): limitBody отвечает 400.
type brokenBody struct{}

func (brokenBody) Read([]byte) (int, error) {
	return 0, errors.New("соединение оборвано")
}

// Заголовки безопасности есть на любом ответе: успешном, 401, 404, 405, служебном
// /healthz (здесь — 503 от закрытого пула), 413 и 400 от limitBody. HSTS — только
// если включён.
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
			tooLarge := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login",
				strings.NewReader(strings.Repeat("x", maxRequestBody+1)))
			broken := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", brokenBody{})
			broken.ContentLength = -1 // длина неизвестна — limitBody читает тело
			for _, req := range []struct {
				method, path string
				status       int
				r            *http.Request
			}{
				{http.MethodGet, healthzPath, http.StatusServiceUnavailable, nil},
				{http.MethodGet, "/api/v1/me", http.StatusUnauthorized, nil},
				{http.MethodGet, "/api/v1/nowhere", http.StatusNotFound, nil},
				{http.MethodPost, "/api/v1/currencies", http.StatusMethodNotAllowed, nil},
				{http.MethodPost, "/api/v1/auth/login", http.StatusRequestEntityTooLarge, tooLarge},
				{http.MethodPost, "/api/v1/auth/login", http.StatusBadRequest, broken},
			} {
				var rec *httptest.ResponseRecorder
				if req.r != nil {
					rec = httptest.NewRecorder()
					h.ServeHTTP(rec, req.r)
				} else {
					rec = do(t, h, req.method, req.path)
				}
				if rec.Code != req.status {
					t.Errorf("%s %s: статус %d, ожидался %d", req.method, req.path, rec.Code, req.status)
				}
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
