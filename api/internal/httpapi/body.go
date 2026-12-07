package httpapi

import (
	"bytes"
	"errors"
	"io"
	"net/http"
	"unicode/utf8"

	"personal-accounting/api/internal/problem"
)

// maxRequestBody — предел тела любого запроса под /api. Самое большое тело
// по контракту — PUT /accounts/order: до 500 uuid (~20 КиБ); остальные —
// формы на единицы КиБ. 64 КиБ — с запасом для них и в тысячи раз меньше
// того, чем аудит раздувал процесс (150 МБ на /auth/login без входа).
const maxRequestBody = 64 << 10

// limitBody читает тело запроса целиком, но не больше maxRequestBody, до
// проверки по контракту, и подставляет прочитанное обратно в r.Body.
//
// Почему читать здесь, а не только обернуть r.Body в http.MaxBytesReader:
// kin-openapi (requestValidator) читает тело сам и превращает любую ошибку
// чтения в «не удалось разобрать запрос» — превышение лимита пришлось бы
// выуживать из его ошибок. Здесь же http.MaxBytesError видна напрямую,
// и в том же месте проверяется UTF-8 (техдолг №51): encoding/json молча
// заменяет невалидные байты на U+FFFD, и имя «�����» сохранилось бы в БД.
//
// Память: io.ReadAll из MaxBytesReader читает не больше maxRequestBody+1
// байт, остаток в память не попадает. Заявленный Content-Length больше
// лимита отклоняется сразу, без чтения.
func limitBody(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body == nil || r.Body == http.NoBody {
			next.ServeHTTP(w, r)
			return
		}
		if r.ContentLength > maxRequestBody {
			// Остаток тела net/http дочитывать не станет: соединение закроется.
			w.Header().Set("Connection", "close")
			problem.Write(w, problem.RequestTooLarge())
			return
		}
		// MaxBytesReader, в отличие от io.LimitReader, сообщает о превышении
		// ошибкой и сам просит net/http закрыть соединение после ответа.
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBody))
		if err != nil {
			// errors.AsType (Go 1.26) — проверка типа ошибки с учётом обёрток:
			// как type switch, но и сквозь fmt.Errorf("%w").
			if _, tooLarge := errors.AsType[*http.MaxBytesError](err); tooLarge {
				problem.Write(w, problem.RequestTooLarge())
				return
			}
			// Клиент оборвал передачу или истёк ReadTimeout сервера.
			problem.Write(w, problem.BadRequest("Не удалось прочитать тело запроса."))
			return
		}
		if !utf8.Valid(body) {
			problem.Write(w, problem.BadRequest("Тело запроса — не UTF-8."))
			return
		}
		r.Body = io.NopCloser(bytes.NewReader(body))
		// Тело прочитано целиком — длина известна, даже если клиент прислал
		// его по частям (chunked): так проверка «тело у операции без тела»
		// в requestValidator видит и такое тело.
		r.ContentLength = int64(len(body))
		next.ServeHTTP(w, r)
	})
}
