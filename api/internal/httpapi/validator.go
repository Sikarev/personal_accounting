package httpapi

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	netmail "net/mail"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers"
	"github.com/go-chi/chi/v5"

	"personal-accounting/api/internal/mail"
	"personal-accounting/api/internal/problem"
)

// Формат uuid kin-openapi по умолчанию не проверяет, а его встроенный шаблон
// RFC 4122 допускает только версии 1–5 — наши id это uuidv7. Регистрация
// глобальная (реестр форматов kin-openapi): когда это писалось (v0.142.0), опция
// Options.SchemaValidationOptions не применялась к параметрам (с v0.153.0 применяется,
// но реестр по-прежнему работает — переносить незачем). init выполняется один раз до main,
// поэтому гонок нет, а значение не меняется — это настройка библиотеки, не состояние.
func init() {
	openapi3.DefineStringFormatValidator("uuid", openapi3.NewRegexpFormatValidator(
		`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`))
	// format: email kin-openapi по умолчанию не проверяет. Пробелы по краям
	// допускаем: сервер их обрезает (normalizeEmail), ошибкой они не считаются.
	openapi3.DefineStringFormatCallback("email", func(s string) error {
		s = strings.TrimSpace(s)
		if hasControlChars(s) {
			return errors.New("invalid email")
		}
		// Похоже на адрес, но с не латинскими буквами («иван@почта.рф»): свой
		// код нарушения, чтобы клиент сказал не «проверьте формат», а «такие
		// адреса не поддерживаются». Проверка до net/mail: его правила для UTF-8
		// не должны решать, какой из двух кодов увидит пользователь.
		// Остальные не-ASCII символы (неразрывный пробел, пробел нулевой
		// ширины, «№») — ошибка формата: net/mail часть из них пропускает,
		// а письмо на такой адрес всё равно не ушло бы.
		if !mail.IsASCII(s) {
			if validEmail.MatchString(s) && nonASCIIOnlyLetters(s) {
				return errEmailUnsupported
			}
			return errors.New("invalid email")
		}
		if !isValidEmail(s) {
			return errors.New("invalid email")
		}
		return nil
	})
	// Встроенная проверка format: date — только шаблон YYYY-MM-DD, она
	// пропускает «2026-02-31» (техдолг №9). Такая дата дошла бы до разбора
	// тела и вернула бы 400 вместо 422 у поля. time.Parse проверяет, что
	// день существует.
	openapi3.DefineStringFormatCallback("date", func(s string) error {
		if !isValidDate(s) {
			return errors.New("invalid date")
		}
		return nil
	})
}

// isValidDate — существующая дата YYYY-MM-DD. Год 0 Postgres не принимает
// (до 1 года н. э. идёт 1 до н. э.), поэтому он тоже ошибка формата, а не 500.
func isValidDate(s string) bool {
	d, err := time.Parse(time.DateOnly, s)
	return err == nil && d.Year() >= 1
}

// hasControlChars сообщает, есть ли в строке управляющие символы (NUL, перевод
// строки, табуляция и т. п.). Им не место в имени и e-mail, а NUL-байт
// Postgres вообще не принимает в text — запрос упал бы с 500.
func hasControlChars(s string) bool {
	return strings.ContainsFunc(s, unicode.IsControl)
}

// validEmail — грубая проверка «что-то@домен.зона» без пробелов. Строже
// проверять незачем: существование адреса подтвердит письмо.
var validEmail = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

// nonASCIIOnlyLetters сообщает, что все не-ASCII символы строки — буквы
// (или диакритические знаки: «é» бывает записана как «e» + U+0301).
// Неразрывный пробел, пробел нулевой ширины и прочие знаки — ошибка формата,
// а не «русские буквы»: текст про раскладку там сбивал бы с толку.
func nonASCIIOnlyLetters(s string) bool {
	return !strings.ContainsFunc(s, func(r rune) bool {
		return r > unicode.MaxASCII && !unicode.IsLetter(r) && !unicode.Is(unicode.Mark, r)
	})
}

// errEmailUnsupported — адрес с не латинскими буквами (кириллица в имени или
// домене, «josé»). Письма отправляются без расширения SMTPUTF8 (оно зависит от
// провайдера), и на такой адрес они не уйдут. В ответе — код email_unsupported.
var errEmailUnsupported = errors.New("email with non-ASCII characters is not supported")

// isValidEmail — грубая проверка плюс требование, чтобы net/mail разбирал
// строку ровно в тот же адрес: иначе («a,b@x.com», «a"b@x.com», «<a@x.com>»)
// регистрация прошла бы, а письма на адрес молча не уходили бы.
func isValidEmail(s string) bool {
	if !validEmail.MatchString(s) {
		return false
	}
	a, err := netmail.ParseAddress(s)
	return err == nil && a.Address == s
}

// specRoutes — операции контракта по ключу «МЕТОД /api/v1/шаблон/{пути}».
//
// Middleware ставятся на маршруты, уже найденные chi, поэтому операцию из
// спецификации ищем по шаблону маршрута chi (у chi и OpenAPI одинаковый синтаксис
// параметров: /accounts/{accountId}), а не роутером kin-openapi.
type specRoutes map[string]*routers.Route

// newSpecRoutes строит таблицу операций. prefix — префикс, под которым
// смонтированы пути спецификации ("/api/v1").
func newSpecRoutes(doc *openapi3.T, prefix string) specRoutes {
	routes := specRoutes{}
	for path, item := range doc.Paths.Map() {
		for method, op := range item.Operations() {
			routes[method+" "+prefix+path] = &routers.Route{
				Spec: doc, Path: path, PathItem: item, Method: method, Operation: op,
			}
		}
	}
	return routes
}

// find возвращает операцию контракта для запроса, уже сопоставленного chi.
func (rs specRoutes) find(r *http.Request) (*routers.Route, bool) {
	rctx := chi.RouteContext(r.Context())
	if rctx == nil {
		return nil, false
	}
	// Для HEAD middleware.GetHead маршрутизирует запрос как GET.
	method := rctx.RouteMethod
	if method == "" {
		method = r.Method
	}
	route, ok := rs[method+" "+rctx.RoutePattern()]
	return route, ok
}

// requestValidator возвращает middleware, которое проверяет запрос по контракту
// (kin-openapi): параметры пути и query, обязательные поля тела, типы, enum,
// длины, лишние поля (при additionalProperties: false). Ответы не проверяются.
// routes — таблица операций контракта (newSpecRoutes), общая с другими middleware.
func requestValidator(logger *slog.Logger, routes specRoutes) func(http.Handler) http.Handler {
	opts := &openapi3filter.Options{
		MultiError: true, // собрать ошибки по всем полям сразу, а не только первую
		// RejectWhenRequestBodyNotSpecified не используем: в kin-openapi v0.142.0
		// он срабатывал на любое тело, даже описанное в контракте (в v0.153.0 исправлено).
		// Проверяем сами ниже — со своим текстом ошибки, а не «Не удалось разобрать запрос».
		// Сессию проверяет свой middleware (authenticate) до валидатора,
		// поэтому здесь проверка схем безопасности — пустая.
		AuthenticationFunc: openapi3filter.NoopAuthenticationFunc,
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			route, ok := routes.find(r)
			if !ok {
				// Маршрут есть в chi, но не в спецификации — ошибка сборки роутера,
				// а не клиента: молча пропустить её нельзя.
				responseErrorHandler(logger)(w, r, fmt.Errorf("операция %s %s не найдена в спецификации", r.Method, r.URL.Path))
				return
			}
			rctx := chi.RouteContext(r.Context())

			// Тело у операции без requestBody в контракте — ошибка клиента.
			if route.Operation.RequestBody == nil && r.ContentLength > 0 {
				problem.Write(w, problem.BadRequest("У этого запроса не должно быть тела."))
				return
			}

			params := make(map[string]string, len(rctx.URLParams.Keys))
			for i, k := range rctx.URLParams.Keys {
				params[k] = rctx.URLParams.Values[i]
			}
			err := openapi3filter.ValidateRequest(r.Context(), &openapi3filter.RequestValidationInput{
				Request: r, PathParams: params, Route: route, Options: opts,
			})
			if err != nil {
				problem.Write(w, validationProblem(err))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// validationProblem превращает ошибки kin-openapi в problem+json:
// ошибки схемы — в validation_failed с errors[] по полям, а тело,
// которое не удалось разобрать как JSON, — в bad_request.
func validationProblem(err error) *problem.Problem {
	var fields []problem.FieldError
	if malformed := collectFieldErrors(err, "", &fields); malformed || len(fields) == 0 {
		return problem.BadRequest("Не удалось разобрать запрос.")
	}
	return problem.Validation(fields...)
}

// collectFieldErrors обходит дерево ошибок (MultiError вложены друг в друга)
// и собирает ошибки полей. param — имя параметра, если обходим его ошибки.
// Возвращает true, если запрос не разобран вовсе (невалидный JSON и т. п.).
func collectFieldErrors(err error, param string, out *[]problem.FieldError) (malformed bool) {
	// Смотрим на конкретный тип текущего узла, а не errors.As: errors.As
	// «проваливается» внутрь RequestError и теряет, к какому параметру относится ошибка.
	switch e := err.(type) {
	case openapi3.MultiError:
		for _, inner := range e {
			if collectFieldErrors(inner, param, out) {
				malformed = true
			}
		}
		return malformed

	case *openapi3filter.RequestError:
		if e.Parameter != nil {
			before := len(*out)
			collectFieldErrors(e.Err, e.Parameter.Name, out)
			if len(*out) == before { // не ошибка схемы: параметр отсутствует или не разобран
				code, msg := "invalid_format", "Некорректный формат параметра."
				if errors.Is(e.Err, openapi3filter.ErrInvalidRequired) {
					code, msg = "required", "Обязательный параметр."
				}
				*out = append(*out, problem.FieldError{Field: e.Parameter.Name, Code: code, Message: msg})
			}
			return false
		}
		if e.Err == nil {
			return true
		}
		return collectFieldErrors(e.Err, param, out)

	case *openapi3.SchemaError:
		*out = append(*out, schemaFieldError(e, param))
		return false
	}

	var schemaErr *openapi3.SchemaError
	if errors.As(err, &schemaErr) {
		*out = append(*out, schemaFieldError(schemaErr, param))
		return false
	}

	// Остальное — ошибки разбора: невалидный JSON, неподдерживаемый Content-Type,
	// отсутствующее обязательное тело.
	return true
}

// kin-openapi сообщает о лишнем поле только текстом причины, имя поля — в кавычках
// (Reason = fmt.Sprintf("property %q is unsupported", k)). Отдельного поля с именем
// у SchemaError нет и в v0.153.0, поэтому регулярка остаётся; если текст изменится
// при обновлении, упадут тесты на unknown_field (validator_test.go и др.).
var unsupportedProperty = regexp.MustCompile(`^property (".*") is unsupported$`)

func schemaFieldError(e *openapi3.SchemaError, param string) problem.FieldError {
	path := e.JSONPointer()
	code, msg := "invalid", "Недопустимое значение."
	switch e.SchemaField {
	case "required":
		code, msg = "required", "Обязательное поле."
	case "type", "nullable":
		code, msg = "invalid_type", "Неверный тип значения."
	case "enum":
		code, msg = "invalid_value", "Значение не из списка допустимых."
	case "maxLength":
		code, msg = "too_long", fmt.Sprintf("Не длиннее %d символов.", derefUint(e.Schema.MaxLength))
	case "minLength":
		code, msg = "too_short", fmt.Sprintf("Не короче %d символов.", e.Schema.MinLength)
	case "maximum", "exclusiveMaximum":
		code, msg = "too_large", "Слишком большое значение."
	case "minimum", "exclusiveMinimum":
		code, msg = "too_small", "Слишком маленькое значение."
	case "maxItems":
		code, msg = "too_many_items", "Слишком много элементов."
	case "minItems":
		code, msg = "too_few_items", "Слишком мало элементов."
	case "pattern", "format":
		code, msg = "invalid_format", "Неверный формат."
		if errors.Is(e.Origin, errEmailUnsupported) {
			code, msg = "email_unsupported", "Адреса с не латинскими буквами не поддерживаются."
		}
	case "properties":
		if m := unsupportedProperty.FindStringSubmatch(e.Reason); m != nil {
			if name, err := strconv.Unquote(m[1]); err == nil {
				path = append(path, name)
			}
			code, msg = "unknown_field", "Неизвестное поле."
		}
	}

	field := strings.Join(path, ".")
	if param != "" {
		field = strings.Join(append([]string{param}, path...), ".")
	}
	return problem.FieldError{Field: field, Code: code, Message: msg}
}

func derefUint(p *uint64) uint64 {
	if p == nil {
		return 0
	}
	return *p
}
