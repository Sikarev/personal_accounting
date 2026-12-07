package config

import (
	"net/netip"
	"reflect"
	"strings"
	"testing"

	"personal-accounting/api/internal/mail"
)

func TestParsePrefixes(t *testing.T) {
	got, err := ParsePrefixes(" 10.0.0.0/8, 192.168.1.7 ,, fd00::/8,10.1.2.3/16")
	if err != nil {
		t.Fatal(err)
	}
	want := []netip.Prefix{
		netip.MustParsePrefix("10.0.0.0/8"),
		netip.MustParsePrefix("192.168.1.7/32"),
		netip.MustParsePrefix("fd00::/8"),
		netip.MustParsePrefix("10.1.0.0/16"), // маска применена
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v", got)
	}
	if _, err := ParsePrefixes("10.0.0.0/33"); err == nil {
		t.Fatal("неверный CIDR принят")
	}
	if _, err := ParsePrefixes("proxy.local"); err == nil {
		t.Fatal("имя хоста принято вместо IP")
	}
}

func TestCookieSecureDefault(t *testing.T) {
	for _, c := range []struct {
		env, secure string
		want        bool
		wantErr     bool
	}{
		{EnvDevelopment, "", false, false},
		{EnvProduction, "", true, false},
		{EnvProduction, "false", false, true}, // в production только HTTPS
		{EnvProduction, "true", true, false},
		{EnvDevelopment, "true", true, false},
		{EnvDevelopment, "maybe", false, true},
	} {
		setProductionMail(t)
		t.Setenv("APP_ENV", c.env)
		t.Setenv("COOKIE_SECURE", c.secure)
		t.Setenv("TRUSTED_PROXIES", "")
		t.Setenv("APP_BASE_URL", "https://app.example.com")
		cfg, err := Load()
		if (err != nil) != c.wantErr {
			t.Fatalf("%+v: ошибка %v", c, err)
		}
		if err == nil && cfg.CookieSecure != c.want {
			t.Fatalf("%+v: CookieSecure = %v", c, cfg.CookieSecure)
		}
	}
}

func TestAppBaseURL(t *testing.T) {
	for _, c := range []struct {
		env, url, want string
		wantErr        bool
	}{
		{EnvDevelopment, "", "http://localhost:5173", false},
		{EnvProduction, "", "", true}, // в production обязателен
		{EnvProduction, "https://app.example.com/", "https://app.example.com", false},
		{EnvDevelopment, "http://192.168.1.5:5173", "http://192.168.1.5:5173", false},
		{EnvDevelopment, "app.example.com", "", true},
		{EnvDevelopment, "ftp://app.example.com", "", true},
		{EnvDevelopment, "https://app.example.com/?x=1", "", true},
	} {
		setProductionMail(t)
		t.Setenv("APP_ENV", c.env)
		t.Setenv("APP_BASE_URL", c.url)
		t.Setenv("COOKIE_SECURE", "")
		t.Setenv("TRUSTED_PROXIES", "")
		cfg, err := Load()
		if (err != nil) != c.wantErr {
			t.Fatalf("%+v: ошибка %v", c, err)
		}
		if err == nil && cfg.AppBaseURL != c.want {
			t.Fatalf("%+v: AppBaseURL = %q", c, cfg.AppBaseURL)
		}
	}
}

// mailEnv — переменные почты; тесты очищают их, чтобы окружение
// разработчика (например, SMTP_TLS в оболочке) не влияло на результат.
var mailEnv = []string{"APP_ENV", "SMTP_HOST", "SMTP_PORT", "SMTP_USERNAME", "SMTP_PASSWORD",
	"SMTP_TLS", "SMTP_EHLO_NAME", "MAIL_FROM", "APP_BASE_URL", "COOKIE_SECURE", "TRUSTED_PROXIES", "DATABASE_URL"}

func clearMailEnv(t *testing.T) {
	t.Helper()
	for _, k := range mailEnv {
		t.Setenv(k, "")
	}
}

// setProductionMail задаёт обязательные в production настройки почты
// и DATABASE_URL, чтобы тесты других переменных не упирались в их отсутствие.
func setProductionMail(t *testing.T) {
	t.Helper()
	clearMailEnv(t)
	t.Setenv("DATABASE_URL", "postgres://app@db.internal:5432/pa")
	t.Setenv("SMTP_HOST", "smtp.example.com")
	t.Setenv("MAIL_FROM", "no-reply@example.com")
}

func TestMailDefaults(t *testing.T) {
	clearMailEnv(t)
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	// Умолчания — под Mailpit из docker-compose.yml: открытый канал, порт 1025.
	if cfg.SMTP != (SMTP{Host: "localhost", Port: "1025", TLS: mail.TLSNone, EHLOName: "localhost"}) {
		t.Fatalf("SMTP: %+v", cfg.SMTP)
	}
	if cfg.MailFrom.Name != "Домашняя бухгалтерия" || cfg.MailFrom.Address != "no-reply@localhost" {
		t.Fatalf("MAIL_FROM: %+v", cfg.MailFrom)
	}

	t.Setenv("MAIL_FROM", "not an address")
	if _, err := Load(); err == nil {
		t.Fatal("неверный MAIL_FROM принят")
	}
	t.Setenv("MAIL_FROM", "почта@example.com")
	if _, err := Load(); err == nil {
		t.Fatal("MAIL_FROM с кириллицей принят")
	}
}

func TestMailProduction(t *testing.T) {
	for _, c := range []struct {
		name    string
		env     map[string]string
		want    SMTP   // проверяется, если ошибки нет
		wantErr string // часть текста ошибки
	}{
		{"без SMTP_HOST", map[string]string{"SMTP_HOST": ""}, SMTP{}, "SMTP_HOST обязателен"},
		{"без MAIL_FROM", map[string]string{"MAIL_FROM": ""}, SMTP{}, "MAIL_FROM обязателен"},
		{"открытый канал", map[string]string{"SMTP_TLS": "none"}, SMTP{}, "SMTP_TLS=none запрещён"},
		{"неизвестный режим", map[string]string{"SMTP_TLS": "ssl"}, SMTP{}, "SMTP_TLS"},
		{"умолчания: STARTTLS на 587, EHLO — хост APP_BASE_URL", nil,
			SMTP{Host: "smtp.example.com", Port: "587", TLS: mail.TLSStartTLS, EHLOName: "app.example.com"}, ""},
		{"неявный TLS на 465", map[string]string{"SMTP_TLS": "TLS", "SMTP_USERNAME": "u", "SMTP_PASSWORD": "p"},
			SMTP{Host: "smtp.example.com", Port: "465", Username: "u", Password: "p", TLS: mail.TLSImplicit, EHLOName: "app.example.com"}, ""},
		{"свои порт и имя EHLO", map[string]string{"SMTP_PORT": "2525", "SMTP_EHLO_NAME": "mail.example.com"},
			SMTP{Host: "smtp.example.com", Port: "2525", TLS: mail.TLSStartTLS, EHLOName: "mail.example.com"}, ""},
		{"имя EHLO с пробелом", map[string]string{"SMTP_EHLO_NAME": "mail example"}, SMTP{}, "SMTP_EHLO_NAME"},
		// Кириллический домен — в punycode, а не ошибка запуска.
		{"EHLO из домена .рф", map[string]string{"APP_BASE_URL": "https://Бухгалтерия.рф"},
			SMTP{Host: "smtp.example.com", Port: "587", TLS: mail.TLSStartTLS, EHLOName: "xn--80abgjpq0bofu1j.xn--p1ai"}, ""},
		// Подчёркивание в имени хоста для EHLO недопустимо: ошибка говорит,
		// откуда имя, и предлагает SMTP_EHLO_NAME.
		{"EHLO из хоста с подчёркиванием", map[string]string{"APP_BASE_URL": "https://my_app.example.com"}, SMTP{}, "взято из хоста APP_BASE_URL"},
		{"хост с подчёркиванием и свой SMTP_EHLO_NAME", map[string]string{"APP_BASE_URL": "https://my_app.example.com", "SMTP_EHLO_NAME": "mail.example.com"},
			SMTP{Host: "smtp.example.com", Port: "587", TLS: mail.TLSStartTLS, EHLOName: "mail.example.com"}, ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			setProductionMail(t)
			t.Setenv("APP_ENV", EnvProduction)
			t.Setenv("APP_BASE_URL", "https://app.example.com")
			for k, v := range c.env {
				t.Setenv(k, v)
			}
			cfg, err := Load()
			if c.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), c.wantErr) {
					t.Fatalf("ошибка %v, ожидалось %q", err, c.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if cfg.SMTP != c.want {
				t.Fatalf("SMTP: %+v", cfg.SMTP)
			}
		})
	}
}

func TestMailDevelopment(t *testing.T) {
	for _, c := range []struct {
		name    string
		env     map[string]string
		want    SMTP
		wantErr string
	}{
		{"настоящий сервер с STARTTLS", map[string]string{"SMTP_HOST": "smtp.example.com", "SMTP_TLS": "starttls", "SMTP_USERNAME": "u"},
			SMTP{Host: "smtp.example.com", Port: "587", Username: "u", TLS: mail.TLSStartTLS, EHLOName: "localhost"}, ""},
		// Пароль не уходит открытым текстом и в разработке: ошибка запуска, а не
		// отказ net/smtp при первой отправке.
		{"логин без TLS", map[string]string{"SMTP_HOST": "smtp.example.com", "SMTP_USERNAME": "u"}, SMTP{}, "SMTP_USERNAME задан при SMTP_TLS=none"},
		{"EHLO для IP в APP_BASE_URL — адресный литерал", map[string]string{"APP_BASE_URL": "http://192.168.1.5:5173"},
			SMTP{Host: "localhost", Port: "1025", TLS: mail.TLSNone, EHLOName: "[192.168.1.5]"}, ""},
		{"EHLO для IPv6", map[string]string{"APP_BASE_URL": "http://[::1]:5173"},
			SMTP{Host: "localhost", Port: "1025", TLS: mail.TLSNone, EHLOName: "[IPv6:::1]"}, ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			clearMailEnv(t)
			for k, v := range c.env {
				t.Setenv(k, v)
			}
			cfg, err := Load()
			if c.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), c.wantErr) {
					t.Fatalf("ошибка %v, ожидалось %q", err, c.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if cfg.SMTP != c.want {
				t.Fatalf("SMTP: %+v", cfg.SMTP)
			}
		})
	}
}

// Production-проверки, не связанные с почтой: без DATABASE_URL и с
// COOKIE_SECURE=false API не стартует; в development без настроек — умолчания.
func TestProductionRequired(t *testing.T) {
	for _, c := range []struct {
		name    string
		env     map[string]string
		wantErr string
	}{
		{"без DATABASE_URL", map[string]string{"DATABASE_URL": ""}, "DATABASE_URL обязателен"},
		{"COOKIE_SECURE=false", map[string]string{"COOKIE_SECURE": "false"}, "COOKIE_SECURE=false запрещён"},
		{"COOKIE_SECURE=0", map[string]string{"COOKIE_SECURE": "0"}, "COOKIE_SECURE=false запрещён"},
		{"всё задано", nil, ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			setProductionMail(t)
			t.Setenv("APP_ENV", EnvProduction)
			t.Setenv("APP_BASE_URL", "https://app.example.com")
			for k, v := range c.env {
				t.Setenv(k, v)
			}
			cfg, err := Load()
			if c.wantErr == "" {
				if err != nil || cfg.DatabaseURL != "postgres://app@db.internal:5432/pa" || !cfg.CookieSecure {
					t.Fatalf("%+v, %v", cfg, err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), c.wantErr) {
				t.Fatalf("ошибка %v, ожидалось %q", err, c.wantErr)
			}
		})
	}

	// В development без .env и переменных — Postgres из docker-compose.yml.
	clearMailEnv(t)
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.DatabaseURL != defaultDatabaseURL || cfg.CookieSecure {
		t.Fatalf("development: DatabaseURL = %q, CookieSecure = %v", cfg.DatabaseURL, cfg.CookieSecure)
	}
}

func TestRatesSettings(t *testing.T) {
	for _, c := range []struct {
		sync, url string
		wantSync  bool
		wantURL   string
		wantErr   bool
	}{
		{"", "", true, "https://www.cbr.ru/scripts", false},
		{"false", "", false, "https://www.cbr.ru/scripts", false},
		{"true", "http://127.0.0.1:9000/scripts/", true, "http://127.0.0.1:9000/scripts", false},
		{"maybe", "", false, "", true},
		{"", "www.cbr.ru", false, "", true},
	} {
		t.Setenv("APP_ENV", EnvDevelopment)
		t.Setenv("APP_BASE_URL", "")
		t.Setenv("COOKIE_SECURE", "")
		t.Setenv("TRUSTED_PROXIES", "")
		t.Setenv("RATES_SYNC", c.sync)
		t.Setenv("CBR_BASE_URL", c.url)
		cfg, err := Load()
		if (err != nil) != c.wantErr {
			t.Fatalf("%+v: ошибка %v", c, err)
		}
		if err == nil && (cfg.RatesSync != c.wantSync || cfg.CBRBaseURL != c.wantURL) {
			t.Fatalf("%+v: RatesSync = %v, CBRBaseURL = %q", c, cfg.RatesSync, cfg.CBRBaseURL)
		}
	}
}
