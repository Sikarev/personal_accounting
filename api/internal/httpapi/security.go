package httpapi

import "net/http"

// Заголовки безопасности ответов API (docs/api.md, «Заголовки безопасности»).
//
// API отдаёт только JSON, problem+json и файлы экспорта — ни HTML, ни скриптов.
// Поэтому CSP запрещает всё (default-src 'none'): если ответ API когда-нибудь
// откроют как страницу (прямая ссылка, ошибка в Content-Type), браузер не
// выполнит в нём ни скрипта, ни стиля и не встроит его во фрейм.
const (
	apiCSP = "default-src 'none'; frame-ancestors 'none'"
	// hstsValue — год, с поддоменами. Только в production: локально API
	// работает по http, а HSTS на localhost сломал бы другие dev-серверы.
	hstsValue = "max-age=31536000; includeSubDomains"
)

// securityHeaders выставляет заголовки безопасности на все ответы роутера.
//
// Cache-Control: no-store — ответы содержат персональные и финансовые данные,
// их не должны сохранять ни браузер, ни промежуточные кэши. Заголовки ставятся
// до обработчика, поэтому обработчик может заменить любой из них своим
// значением (w.Header().Set перезапишет) — так делает экспорт
// (export.go: Content-Disposition, тот же no-store).
func securityHeaders(hsts bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			h := w.Header()
			h.Set("Content-Security-Policy", apiCSP)
			h.Set("X-Content-Type-Options", "nosniff")
			// Адрес API не нужен никому, на кого он мог бы сослаться.
			h.Set("Referrer-Policy", "no-referrer")
			h.Set("Cache-Control", "no-store")
			if hsts {
				h.Set("Strict-Transport-Security", hstsValue)
			}
			next.ServeHTTP(w, r)
		})
	}
}
