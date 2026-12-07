// Package config читает настройки приложения из переменных окружения.
package config

import (
	"errors"
	"fmt"
	netmail "net/mail"
	"net/netip"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"

	"golang.org/x/net/idna"

	"personal-accounting/api/internal/mail"
)

// Окружения, в которых может работать приложение (переменная APP_ENV).
const (
	EnvDevelopment = "development"
	EnvProduction  = "production"
)

type Config struct {
	Env         string // APP_ENV: "development" (по умолчанию) или "production"
	Addr        string // адрес HTTP-сервера, например ":8080"
	DatabaseURL string

	// CookieSecure — флаг Secure у cookie сессии (COOKIE_SECURE).
	// По умолчанию включён в production (выключить там нельзя — ошибка
	// запуска) и выключен в development:
	// локально API работает по http, и браузер не отправил бы Secure-cookie
	// при открытии с телефона по адресу в локальной сети.
	CookieSecure bool
	// TrustedProxies — адреса обратных прокси, которым доверяем X-Forwarded-For
	// (TRUSTED_PROXIES: CIDR или отдельные IP через запятую). По умолчанию пусто:
	// заголовок игнорируется, клиент — адрес соединения.
	TrustedProxies []netip.Prefix
	// CSRFTrustedOrigins — дополнительные origin (CSRF_TRUSTED_ORIGINS, через
	// запятую, например "http://localhost:5173"), с которых разрешены запросы,
	// меняющие данные. Обычно не нужен: страница и API на одном origin.
	CSRFTrustedOrigins []string

	// AppBaseURL — адрес фронтенда без завершающего «/» (APP_BASE_URL), из него
	// собираются ссылки в письмах: AppBaseURL + "/verify-email?token=…".
	// В production обязателен: ссылка на localhost в письме бесполезна.
	AppBaseURL string
	// SMTP — сервер исходящей почты. Умолчания — Mailpit из docker-compose.yml.
	SMTP SMTP
	// MailFrom — отправитель писем (MAIL_FROM), например
	// "Домашняя бухгалтерия <no-reply@example.com>".
	MailFrom netmail.Address

	// RatesSync — фоновая загрузка курсов ЦБ РФ в процессе API (RATES_SYNC,
	// по умолчанию включена). Выключают для работы без сети.
	RatesSync bool
	// CBRBaseURL — адрес XML-сервиса ЦБ без завершающего «/» (CBR_BASE_URL).
	// По умолчанию официальный; другой нужен только для проверки с заглушкой.
	CBRBaseURL string
}

// SMTP — настройки SMTP-сервера (SMTP_HOST, SMTP_PORT, SMTP_USERNAME,
// SMTP_PASSWORD, SMTP_TLS, SMTP_EHLO_NAME). Пустой Username — без входа
// (Mailpit входа не требует).
type SMTP struct {
	Host     string
	Port     string
	Username string
	Password string
	// TLS — режим шифрования (SMTP_TLS: starttls, tls или none).
	TLS mail.TLSMode
	// EHLOName — имя, которым API представляется серверу в EHLO.
	EHLOName string
}

// defaultSMTPPort — порт по умолчанию для режима TLS: стандартные порты
// отправки почты (RFC 8314) и порт Mailpit для открытого канала.
var defaultSMTPPort = map[mail.TLSMode]string{
	mail.TLSStartTLS: "587",
	mail.TLSImplicit: "465",
	mail.TLSNone:     "1025",
}

const (
	// defaultDatabaseURL — Postgres из docker-compose.yml; только для development.
	defaultDatabaseURL = "postgres://pa:pa_dev_password@localhost:5432/pa?sslmode=disable"
	defaultAppBaseURL  = "http://localhost:5173"
	// defaultCBRBaseURL — официальный XML-сервис ЦБ РФ; неофициальные зеркала не используем.
	defaultCBRBaseURL = "https://www.cbr.ru/scripts"
)

// Load возвращает конфигурацию. Значения по умолчанию совпадают
// с docker-compose.yml, поэтому локально ничего настраивать не нужно.
func Load() (Config, error) {
	cfg := Config{
		Env:                getEnv("APP_ENV", EnvDevelopment),
		Addr:               getEnv("API_ADDR", ":8080"),
		DatabaseURL:        os.Getenv("DATABASE_URL"),
		CSRFTrustedOrigins: splitList(os.Getenv("CSRF_TRUSTED_ORIGINS")),
	}
	if cfg.DatabaseURL == "" {
		// Dev-строка с паролем из docker-compose.yml в production означала бы
		// попытку подключиться к localhost и непонятную ошибку соединения.
		if cfg.IsProduction() {
			return Config{}, errors.New("DATABASE_URL обязателен в production")
		}
		cfg.DatabaseURL = defaultDatabaseURL
	}

	cfg.CookieSecure = cfg.IsProduction()
	if v := os.Getenv("COOKIE_SECURE"); v != "" {
		b, err := strconv.ParseBool(v)
		if err != nil {
			return Config{}, fmt.Errorf("COOKIE_SECURE: ожидается true или false, получено %q", v)
		}
		cfg.CookieSecure = b
	}
	if cfg.IsProduction() && !cfg.CookieSecure {
		// В production только HTTPS (requirements.md §7): cookie без Secure
		// браузер отправил бы и по http, где её видно в сети.
		return Config{}, errors.New("COOKIE_SECURE=false запрещён в production: cookie сессии без Secure ушла бы и по http; API в production работает только за HTTPS")
	}

	proxies, err := ParsePrefixes(os.Getenv("TRUSTED_PROXIES"))
	if err != nil {
		return Config{}, fmt.Errorf("TRUSTED_PROXIES: %w", err)
	}
	cfg.TrustedProxies = proxies

	baseURL := os.Getenv("APP_BASE_URL")
	if baseURL == "" {
		if cfg.IsProduction() {
			return Config{}, errors.New("APP_BASE_URL обязателен в production: из него собираются ссылки в письмах")
		}
		baseURL = defaultAppBaseURL
	}
	if cfg.AppBaseURL, err = parseBaseURL(baseURL); err != nil {
		return Config{}, fmt.Errorf("APP_BASE_URL: %w", err)
	}

	if cfg.SMTP, err = loadSMTP(cfg.IsProduction(), cfg.AppBaseURL); err != nil {
		return Config{}, err
	}
	fromValue := os.Getenv("MAIL_FROM")
	if fromValue == "" {
		if cfg.IsProduction() {
			return Config{}, errors.New("MAIL_FROM обязателен в production: адрес на домене, для которого у почтового сервиса настроены SPF и DKIM")
		}
		fromValue = "Домашняя бухгалтерия <no-reply@localhost>"
	}
	from, err := netmail.ParseAddress(fromValue)
	if err != nil {
		return Config{}, fmt.Errorf("MAIL_FROM: %w", err)
	}
	if !mail.IsASCII(from.Address) {
		// Без SMTPUTF8 такой адрес не уйдёт в MAIL FROM (см. mail.SMTP).
		return Config{}, fmt.Errorf("MAIL_FROM: адрес %q с не-ASCII символами не поддерживается", from.Address)
	}
	cfg.MailFrom = *from

	cfg.RatesSync = true
	if v := os.Getenv("RATES_SYNC"); v != "" {
		b, err := strconv.ParseBool(v)
		if err != nil {
			return Config{}, fmt.Errorf("RATES_SYNC: ожидается true или false, получено %q", v)
		}
		cfg.RatesSync = b
	}
	if cfg.CBRBaseURL, err = parseBaseURL(getEnv("CBR_BASE_URL", defaultCBRBaseURL)); err != nil {
		return Config{}, fmt.Errorf("CBR_BASE_URL: %w", err)
	}
	return cfg, nil
}

// loadSMTP читает настройки SMTP. Умолчание режима TLS зависит только от
// окружения, как у COOKIE_SECURE: в development — открытый канал к Mailpit,
// в production — STARTTLS; открытый канал в production запрещён.
func loadSMTP(production bool, appBaseURL string) (SMTP, error) {
	s := SMTP{
		Host:     os.Getenv("SMTP_HOST"),
		Username: os.Getenv("SMTP_USERNAME"),
		Password: os.Getenv("SMTP_PASSWORD"),
	}
	if s.Host == "" {
		if production {
			return SMTP{}, errors.New("SMTP_HOST обязателен в production: без него письма подтверждения и сброса пароля не уйдут")
		}
		s.Host = "localhost"
	}

	s.TLS = mail.TLSMode(strings.ToLower(os.Getenv("SMTP_TLS")))
	if s.TLS == "" {
		s.TLS = mail.TLSNone
		if production {
			s.TLS = mail.TLSStartTLS
		}
	}
	if _, ok := defaultSMTPPort[s.TLS]; !ok {
		return SMTP{}, fmt.Errorf("SMTP_TLS: ожидается starttls, tls или none, получено %q", s.TLS)
	}
	if production && s.TLS == mail.TLSNone {
		return SMTP{}, errors.New("SMTP_TLS=none запрещён в production: пароль SMTP и ссылки из писем ушли бы открытым текстом; укажите starttls (порт 587) или tls (порт 465)")
	}
	if s.TLS == mail.TLSNone && s.Username != "" {
		// net/smtp сам не отдаст пароль по открытому каналу, кроме localhost;
		// но и на localhost это ошибка настройки, а не то, что задумано.
		return SMTP{}, errors.New("SMTP_USERNAME задан при SMTP_TLS=none: пароль ушёл бы открытым текстом; укажите SMTP_TLS=starttls или tls")
	}
	s.Port = getEnv("SMTP_PORT", defaultSMTPPort[s.TLS])

	// EHLO — имя хоста API. По умолчанию — хост APP_BASE_URL: в production
	// он обязателен и это реальное имя сервиса; «localhost», который шлёт
	// net/smtp, часть серверов считает признаком спама или отвергает.
	s.EHLOName = os.Getenv("SMTP_EHLO_NAME")
	if s.EHLOName != "" {
		if !validEHLOName.MatchString(s.EHLOName) {
			return SMTP{}, fmt.Errorf("SMTP_EHLO_NAME: ожидается имя хоста вида app.example.com, получено %q", s.EHLOName)
		}
		return s, nil
	}
	u, err := url.Parse(appBaseURL)
	if err != nil {
		return SMTP{}, fmt.Errorf("APP_BASE_URL: %w", err)
	}
	host := u.Hostname()
	// Кириллический домен («бухгалтерия.рф») в EHLO — только в punycode
	// (xn--…): команды SMTP без SMTPUTF8 — ASCII. idna.Lookup — профиль для
	// поиска имён в DNS, как у браузера; IP-адрес он не трогает.
	if ascii, err := idna.Lookup.ToASCII(host); err == nil {
		host = ascii
	}
	s.EHLOName = ehloName(host)
	if !validEHLOName.MatchString(s.EHLOName) {
		// Пользователь SMTP_EHLO_NAME не задавал — ошибка должна сказать,
		// откуда взялось имя и как это исправить.
		return SMTP{}, fmt.Errorf("имя для EHLO взято из хоста APP_BASE_URL (%q) и не подходит для SMTP; задайте SMTP_EHLO_NAME, например mail.example.com", u.Hostname())
	}
	return s, nil
}

// validEHLOName — доменное имя или адресный литерал в квадратных скобках
// (RFC 5321, 4.1.3): только ASCII, без пробелов и переводов строки.
var validEHLOName = regexp.MustCompile(`^([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*|\[[0-9A-Za-z:.]+\])$`)

// ehloName — имя для EHLO из хоста адреса. IP-адрес по RFC 5321 передаётся
// литералом: «[192.168.1.5]», «[IPv6:::1]».
func ehloName(host string) string {
	a, err := netip.ParseAddr(host)
	if err != nil {
		return host
	}
	if a.Is4() || a.Is4In6() {
		return "[" + a.Unmap().String() + "]"
	}
	return "[IPv6:" + a.String() + "]"
}

// parseBaseURL проверяет, что s — абсолютный http(s)-адрес без query и fragment,
// и убирает завершающий «/», чтобы к нему можно было дописать путь.
func parseBaseURL(s string) (string, error) {
	u, err := url.Parse(s)
	if err != nil {
		return "", err
	}
	if (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.RawQuery != "" || u.Fragment != "" {
		return "", fmt.Errorf("ожидается адрес вида https://example.com, получено %q", s)
	}
	return strings.TrimRight(s, "/"), nil
}

// IsProduction сообщает, запущено ли приложение в боевом окружении.
func (c Config) IsProduction() bool {
	return c.Env == EnvProduction
}

// ParsePrefixes разбирает список CIDR через запятую. Отдельный IP без маски
// означает ровно этот адрес (/32 для IPv4, /128 для IPv6).
func ParsePrefixes(s string) ([]netip.Prefix, error) {
	var out []netip.Prefix
	for _, item := range splitList(s) {
		if strings.Contains(item, "/") {
			p, err := netip.ParsePrefix(item)
			if err != nil {
				return nil, fmt.Errorf("%q: %w", item, err)
			}
			out = append(out, p.Masked())
			continue
		}
		a, err := netip.ParseAddr(item)
		if err != nil {
			return nil, fmt.Errorf("%q: %w", item, err)
		}
		a = a.Unmap()
		out = append(out, netip.PrefixFrom(a, a.BitLen()))
	}
	return out, nil
}

// splitList разбивает строку по запятым, обрезает пробелы и пропускает пустые элементы.
func splitList(s string) []string {
	var out []string
	for item := range strings.SplitSeq(s, ",") {
		if item = strings.TrimSpace(item); item != "" {
			out = append(out, item)
		}
	}
	return out
}

func getEnv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}
