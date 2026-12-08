// Команда api — HTTP-сервер приложения.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
	// Встраивает базу часовых поясов IANA в бинарник: time.LoadLocation
	// работает и на Windows, и в минимальном контейнере без /usr/share/zoneinfo.
	_ "time/tzdata"

	"personal-accounting/api/internal/cleanup"
	"personal-accounting/api/internal/config"
	pgdb "personal-accounting/api/internal/db"
	"personal-accounting/api/internal/httpapi"
	"personal-accounting/api/internal/logging"
	"personal-accounting/api/internal/mail"
	"personal-accounting/api/internal/rates"
)

const (
	// mailSendTimeout — предел на отправку одного письма (соединение, TLS, передача).
	mailSendTimeout = 30 * time.Second
	// shutdownTimeout — сколько ждать текущие запросы при остановке;
	// столько же потом ждём письма, отправка которых уже началась.
	shutdownTimeout = 10 * time.Second

	// Таймауты HTTP-сервера: медленный клиент не должен держать соединение
	// и горутину бесконечно (аудит безопасности этапа 6, п. 1.1).
	//
	// readHeaderTimeout — на заголовки запроса.
	readHeaderTimeout = 5 * time.Second
	// readTimeout — на весь запрос с телом. Тело не больше 64 КиБ
	// (httpapi.maxRequestBody) — 15 с хватает и на медленном мобильном канале.
	readTimeout = 15 * time.Second
	// idleTimeout — сколько держать keep-alive соединение без запросов.
	idleTimeout = 120 * time.Second
	// maxHeaderBytes — предел заголовков (по умолчанию в Go 1 МиБ). Наши
	// заголовки — cookie сессии и служебные, это сотни байт.
	maxHeaderBytes = 16 << 10
	// WriteTimeout не задаём: он общий на весь ответ и оборвал бы долгую
	// выгрузку CSV. У экспорта свой дедлайн на каждую запись (httpapi,
	// Options.ExportWriteTimeout), остальные ответы маленькие.
)

func main() {
	// В Go принято, чтобы main только вызывал run и обрабатывал ошибку:
	// так логику проще тестировать, а выход из программы — в одном месте.
	if err := run(); err != nil {
		slog.Error("api stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	envFile, err := config.LoadDotEnv()
	if err != nil {
		return err
	}
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	// Логгер передаём в роутер явно. slog.SetDefault нужен для того, что пишет
	// в лог без явного логгера (в т. ч. ошибки в main выше) — формат будет тем же.
	logger := logging.New(os.Stdout, cfg.IsProduction())
	slog.SetDefault(logger)
	if cfg.IsProduction() && len(cfg.TrustedProxies) == 0 {
		// Не ошибка: API может принимать соединения и напрямую. Но за обратным
		// прокси без этой настройки клиентом считается прокси, и все
		// пользователи делят его лимиты по IP (docs/api.md, «Реальный IP клиента»).
		logger.Warn("TRUSTED_PROXIES не задан: X-Forwarded-For игнорируется; " +
			"если API работает за обратным прокси, все клиенты будут делить один лимит частоты по IP прокси")
	}

	// ctx отменится по Ctrl+C или SIGTERM (так останавливает контейнер Docker).
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// pgdb.NewPool — пул с общими параметрами соединений (свой план запроса на
	// каждое выполнение, см. internal/db/pool.go).
	db, err := pgdb.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()

	mailer := mail.NewBackground(mail.SMTP{
		Host:     cfg.SMTP.Host,
		Port:     cfg.SMTP.Port,
		Username: cfg.SMTP.Username,
		Password: cfg.SMTP.Password,
		From:     cfg.MailFrom,
		TLS:      cfg.SMTP.TLS,
		EHLOName: cfg.SMTP.EHLOName,
	}, logger, mailSendTimeout)

	// Курсы ЦБ загружаются в фоне: при старте догружается недостающее, затем
	// раз в rates.DefaultInterval. Ошибки — в лог, API от них не зависит.
	// ratesDone закрывается, когда цикл вышел (после отмены ctx).
	ratesDone := make(chan struct{})
	if cfg.RatesSync {
		syncer := rates.NewSyncer(rates.NewClient(cfg.CBRBaseURL), db, logger, rates.Options{})
		go func() {
			defer close(ratesDone)
			syncer.Run(ctx, rates.DefaultInterval)
		}()
	} else {
		close(ratesDone)
		logger.Info("rates: sync disabled (RATES_SYNC=false)")
	}

	// Чистка просроченных сессий и токенов писем — тоже в фоне: при старте
	// и раз в cleanup.DefaultInterval. Несколько экземпляров API ей не мешают
	// (SKIP LOCKED, удаление идемпотентно — см. internal/cleanup).
	cleanupDone := make(chan struct{})
	go func() {
		defer close(cleanupDone)
		cleanup.New(db, logger, cleanup.Options{}).Run(ctx, cleanup.DefaultInterval)
	}()

	router, err := httpapi.NewRouter(logger, db, httpapi.Options{
		CookieSecure:       cfg.CookieSecure,
		HSTS:               cfg.IsProduction(),
		TrustedProxies:     cfg.TrustedProxies,
		CSRFTrustedOrigins: cfg.CSRFTrustedOrigins,
		Mail:               mailer,
		AppBaseURL:         cfg.AppBaseURL,
	})
	if err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           router,
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		IdleTimeout:       idleTimeout,
		MaxHeaderBytes:    maxHeaderBytes,
	}

	// ListenAndServe блокирует выполнение, поэтому запускаем его в горутине,
	// а ошибку передаём через канал.
	errCh := make(chan error, 1)
	go func() {
		logger.Info("api listening", "addr", cfg.Addr, "env", cfg.Env,
			"cookie_secure", cfg.CookieSecure, "trusted_proxies", len(cfg.TrustedProxies),
			"smtp", cfg.SMTP.Host+":"+cfg.SMTP.Port, "smtp_tls", cfg.SMTP.TLS, "app_base_url", cfg.AppBaseURL, "env_file", envFile)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		logger.Info("shutting down")
	}

	// Даём текущим запросам до shutdownTimeout на завершение.
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	shutdownErr := srv.Shutdown(shutdownCtx)

	// Закрываем отправку: если Shutdown вышел по таймауту, обработчики ещё
	// могут работать, и их письма уже не начнутся (будет предупреждение в логе).
	// Затем дожидаемся писем, отправка которых уже началась (очереди нет —
	// иначе они бы потерялись), но не дольше shutdownTimeout: зависший
	// SMTP-сервер не должен держать остановку.
	mailer.Close()
	mailCtx, cancelMail := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancelMail()
	if err := mailer.Wait(mailCtx); err != nil {
		logger.Warn("shutdown: не все письма отправлены", "err", err)
	}

	// Синхронизация курсов видит отменённый ctx и прерывает запросы к ЦБ и БД;
	// ждём её выхода, чтобы не закрыть пул БД (defer db.Close) под ней.
	select {
	case <-ratesDone:
	case <-time.After(shutdownTimeout):
		logger.Warn("shutdown: синхронизация курсов не остановилась вовремя")
	}
	// Так же ждём чистку: запросы к БД отменяются вместе с ctx.
	select {
	case <-cleanupDone:
	case <-time.After(shutdownTimeout):
		logger.Warn("shutdown: чистка таблиц не остановилась вовремя")
	}
	return shutdownErr
}
