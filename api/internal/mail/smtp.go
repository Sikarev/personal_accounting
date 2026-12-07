package mail

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/hex"
	"errors"
	"fmt"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/smtp"
	"net/textproto"
	"strings"
	"time"
)

// TLSMode — режим шифрования соединения с SMTP-сервером.
type TLSMode string

const (
	// TLSStartTLS — открытое соединение, затем обязательный STARTTLS (порт 587).
	// Если сервер STARTTLS не предлагает — ошибка: ни пароль, ни письмо
	// не уходят по открытому каналу (защита от атаки «вычеркнуть STARTTLS»).
	TLSStartTLS TLSMode = "starttls"
	// TLSImplicit — TLS с первого байта, «неявный TLS» (порт 465, RFC 8314).
	TLSImplicit TLSMode = "tls"
	// TLSNone — без шифрования, STARTTLS не выполняется, даже если предложен.
	// Только для Mailpit в разработке; в production запрещён конфигурацией.
	TLSNone TLSMode = "none"
)

// SMTP отправляет письма через SMTP-сервер (в разработке — Mailpit).
//
// Режим TLS задаётся явно (TLS), без «STARTTLS, если сервер предложит»:
// посредник в сети мог бы убрать STARTTLS из ответа EHLO, и пароль ушёл бы
// открытым текстом. Вход (PLAIN) — если задан Username, и только по TLS.
// Сертификат сервера проверяется по Host.
//
// В отличие от smtp.SendMail, учитывает ctx: соединение закрывается
// по таймауту или отмене, и горутина отправки не висит вечно.
type SMTP struct {
	Host     string
	Port     string
	Username string
	Password string
	From     mail.Address
	TLS      TLSMode
	// EHLOName — имя, которым клиент представляется в EHLO. Пустое —
	// «localhost», как у net/smtp (годится только для Mailpit).
	EHLOName string

	// rootCAs — доверенные корневые сертификаты; nil — системные.
	// Задают только тесты пакета (самоподписанный сертификат тестового сервера).
	rootCAs *x509.CertPool
}

// ErrUnsupportedAddress — адрес с не-ASCII символами: без расширения SMTPUTF8
// (его не поддерживаем) такой адрес нельзя передать в RCPT TO.
var ErrUnsupportedAddress = errors.New("mail: адрес с не-ASCII символами не поддерживается (нет SMTPUTF8)")

func (s SMTP) Send(ctx context.Context, msg Message) error {
	raw, to, err := build(s.From, msg, time.Now())
	if err != nil {
		return err
	}
	// Контракт API такие адреса не принимает, но в БД могли остаться
	// записанные раньше. Отказ здесь понятнее в логе, чем ответ сервера.
	if !IsASCII(to) || !IsASCII(s.From.Address) {
		return ErrUnsupportedAddress
	}
	switch s.TLS {
	case TLSStartTLS, TLSImplicit, TLSNone:
	default:
		return fmt.Errorf("smtp: неизвестный режим TLS %q", s.TLS)
	}
	if s.TLS == TLSNone && s.Username != "" {
		return errors.New("smtp: вход без TLS запрещён — пароль ушёл бы открытым текстом")
	}

	tlsConfig := &tls.Config{ServerName: s.Host, RootCAs: s.rootCAs, MinVersion: tls.VersionTLS12}
	addr := net.JoinHostPort(s.Host, s.Port)
	var conn net.Conn
	if s.TLS == TLSImplicit {
		d := tls.Dialer{Config: tlsConfig}
		conn, err = d.DialContext(ctx, "tcp", addr)
	} else {
		var d net.Dialer
		conn, err = d.DialContext(ctx, "tcp", addr)
	}
	if err != nil {
		return fmt.Errorf("smtp dial: %w", err)
	}
	// net/smtp не принимает context. Поэтому: срок контекста — дедлайн
	// соединения, а отмена контекста закрывает соединение, и любая
	// операция smtp.Client сразу вернёт ошибку.
	if deadline, ok := ctx.Deadline(); ok {
		_ = conn.SetDeadline(deadline)
	}
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()

	// NewClient сам замечает *tls.Conn (неявный TLS) и считает соединение
	// защищённым — это нужно smtp.PlainAuth.
	c, err := smtp.NewClient(conn, s.Host)
	if err != nil {
		_ = conn.Close()
		return fmt.Errorf("smtp handshake: %w", err)
	}
	defer c.Close()

	// Hello — до любой другой команды, иначе net/smtp пошлёт EHLO localhost.
	// После STARTTLS net/smtp повторяет EHLO с тем же именем.
	if s.EHLOName != "" {
		if err := c.Hello(s.EHLOName); err != nil {
			return fmt.Errorf("smtp EHLO: %w", err)
		}
	}
	if s.TLS == TLSStartTLS {
		if ok, _ := c.Extension("STARTTLS"); !ok {
			return errors.New("smtp: сервер не предлагает STARTTLS, а SMTP_TLS=starttls — письмо не отправлено")
		}
		if err := c.StartTLS(tlsConfig); err != nil {
			return fmt.Errorf("smtp starttls: %w", err)
		}
	}
	if s.Username != "" {
		if ok, _ := c.Extension("AUTH"); !ok {
			return errors.New("smtp: сервер не поддерживает AUTH, а SMTP_USERNAME задан")
		}
		if err := c.Auth(smtp.PlainAuth("", s.Username, s.Password, s.Host)); err != nil {
			return fmt.Errorf("smtp auth: %w", err)
		}
	}
	if err := c.Mail(s.From.Address); err != nil {
		return fmt.Errorf("smtp MAIL FROM: %w", err)
	}
	// Разобранный адрес, а не msg.To как есть: «<a@x.com>» иначе ушёл бы
	// как RCPT TO:<<a@x.com>>, а адрес с именем — вовсе не тем получателем.
	if err := c.Rcpt(to); err != nil {
		return fmt.Errorf("smtp RCPT TO: %w", err)
	}
	w, err := c.Data()
	if err != nil {
		return fmt.Errorf("smtp DATA: %w", err)
	}
	if _, err := w.Write(raw); err != nil {
		return fmt.Errorf("smtp write: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("smtp end of data: %w", err)
	}
	return c.Quit()
}

// build собирает письмо в формате RFC 5322: multipart/alternative
// с text/plain и text/html в UTF-8. Тело — в quoted-printable: строки
// не длиннее 76 символов, кириллица передаётся без потерь через любые
// SMTP-серверы. Заголовки с кириллицей кодируются encoded-word (RFC 2047).
// Возвращает и адрес получателя для конверта (RCPT TO) — тот же, что в To.
func build(from mail.Address, msg Message, now time.Time) (raw []byte, rcpt string, err error) {
	// Перевод строки в заголовке позволил бы дописать свои заголовки
	// (header injection). Адрес проверяет контракт, но держим защиту здесь.
	if strings.ContainsAny(msg.To, "\r\n") || strings.ContainsAny(msg.Subject, "\r\n") {
		return nil, "", errors.New("mail: перевод строки в заголовке письма")
	}
	to, err := mail.ParseAddress(msg.To)
	if err != nil {
		return nil, "", fmt.Errorf("mail: адрес получателя: %w", err)
	}

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	for _, part := range []struct{ contentType, content string }{
		// Порядок важен: почтовый клиент показывает последнюю часть, которую умеет.
		{"text/plain; charset=utf-8", msg.Text},
		{"text/html; charset=utf-8", msg.HTML},
	} {
		pw, err := mw.CreatePart(textproto.MIMEHeader{
			"Content-Type":              {part.contentType},
			"Content-Transfer-Encoding": {"quoted-printable"},
		})
		if err != nil {
			return nil, "", err
		}
		qp := quotedprintable.NewWriter(pw)
		if _, err := qp.Write([]byte(part.content)); err != nil {
			return nil, "", err
		}
		if err := qp.Close(); err != nil {
			return nil, "", err
		}
	}
	if err := mw.Close(); err != nil {
		return nil, "", err
	}

	var b bytes.Buffer
	header := func(k, v string) { b.WriteString(k + ": " + v + "\r\n") }
	header("From", from.String()) // mail.Address.String кодирует имя по RFC 2047
	header("To", (&mail.Address{Address: to.Address}).String())
	header("Subject", mime.QEncoding.Encode("utf-8", msg.Subject))
	header("Date", now.Format(time.RFC1123Z))
	header("Message-ID", messageID(from.Address))
	header("MIME-Version", "1.0")
	header("Content-Type", "multipart/alternative; boundary="+mw.Boundary())
	b.WriteString("\r\n")
	b.Write(body.Bytes())
	return b.Bytes(), to.Address, nil
}

// IsASCII сообщает, что в строке только ASCII-символы. Адрес с другими
// символами без SMTPUTF8 (его не поддерживаем) в письмо не передать.
func IsASCII(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] >= 0x80 {
			return false
		}
	}
	return true
}

// messageID — уникальный идентификатор письма вида <случайное@домен-отправителя>.
// Без него часть спам-фильтров снижает доверие к письму.
func messageID(from string) string {
	domain := "localhost"
	if i := strings.LastIndexByte(from, '@'); i >= 0 {
		domain = from[i+1:]
	}
	r := make([]byte, 16)
	_, _ = rand.Read(r)
	return "<" + hex.EncodeToString(r) + "@" + domain + ">"
}
