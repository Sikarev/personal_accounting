package mail

import (
	"bufio"
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"errors"
	"io"
	"log/slog"
	"math/big"
	"mime"
	"mime/multipart"
	"net"
	"net/mail"
	"net/textproto"
	"strings"
	"sync"
	"testing"
	"time"
)

var testFrom = mail.Address{Name: "Домашняя бухгалтерия", Address: "no-reply@example.com"}

func TestBuildMultipartAndCyrillic(t *testing.T) {
	msg, err := VerifyEmail(Letter{Email: "ivan@example.com", Link: "http://localhost:5173/verify-email#token=abc_-1"})
	if err != nil {
		t.Fatal(err)
	}
	raw, rcpt, err := build(testFrom, msg, time.Date(2026, 11, 21, 10, 0, 0, 0, time.UTC))
	if err != nil || rcpt != "ivan@example.com" {
		t.Fatal(rcpt, err)
	}

	// Разбираем письмо так же, как почтовый клиент.
	m, err := mail.ReadMessage(bytes.NewReader(raw))
	if err != nil {
		t.Fatal(err)
	}
	dec := new(mime.WordDecoder)
	subject, err := dec.DecodeHeader(m.Header.Get("Subject"))
	if err != nil || subject != "Подтвердите e-mail в Домашней бухгалтерии" {
		t.Fatalf("тема: %q, %v; сырая: %q", subject, err, m.Header.Get("Subject"))
	}
	from, err := m.Header.AddressList("From")
	if err != nil || from[0].Name != testFrom.Name || from[0].Address != testFrom.Address {
		t.Fatalf("From: %v %v", from, err)
	}
	if to := m.Header.Get("To"); to != "<ivan@example.com>" {
		t.Fatalf("To: %q", to)
	}
	for _, h := range []string{"Date", "Message-Id", "Mime-Version"} {
		if m.Header.Get(h) == "" {
			t.Errorf("нет заголовка %s", h)
		}
	}
	// В сыром письме только ASCII: кириллица закодирована.
	for _, b := range raw {
		if b > 127 {
			t.Fatal("в письме есть не-ASCII байты")
		}
	}

	mediaType, params, err := mime.ParseMediaType(m.Header.Get("Content-Type"))
	if err != nil || mediaType != "multipart/alternative" {
		t.Fatalf("Content-Type: %q %v", mediaType, err)
	}
	mr := multipart.NewReader(m.Body, params["boundary"])
	var parts []string
	var bodies []string
	for {
		p, err := mr.NextPart() // сам декодирует quoted-printable
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(p)
		parts = append(parts, p.Header.Get("Content-Type"))
		bodies = append(bodies, string(b))
	}
	if len(parts) != 2 || parts[0] != "text/plain; charset=utf-8" || parts[1] != "text/html; charset=utf-8" {
		t.Fatalf("части: %v", parts)
	}
	if !strings.Contains(bodies[0], "Здравствуйте!") || !strings.Contains(bodies[0], "http://localhost:5173/verify-email#token=abc_-1") {
		t.Fatalf("текст: %s", bodies[0])
	}
	if !strings.Contains(bodies[1], `href="http://localhost:5173/verify-email#token=abc_-1"`) {
		t.Fatalf("ссылка в HTML: %s", bodies[1])
	}
}

func TestBuildRejectsHeaderInjection(t *testing.T) {
	for _, msg := range []Message{
		{To: "a@example.com\r\nBcc: b@example.com", Subject: "x"},
		{To: "a@example.com", Subject: "x\nBcc: b@example.com"},
		{To: "not an address", Subject: "x"},
	} {
		if _, _, err := build(testFrom, msg, time.Now()); err == nil {
			t.Errorf("принято: %+v", msg)
		}
	}
}

func TestResetPasswordTemplate(t *testing.T) {
	msg, err := ResetPassword(Letter{Email: "anna@example.com", Link: "https://app.example/reset-password#token=t"})
	if err != nil {
		t.Fatal(err)
	}
	if msg.To != "anna@example.com" || msg.Subject != "Восстановление пароля в Домашней бухгалтерии" ||
		!strings.Contains(msg.Text, "https://app.example/reset-password#token=t") ||
		!strings.Contains(msg.HTML, `href="https://app.example/reset-password#token=t"`) {
		t.Fatalf("%+v", msg)
	}
}

// Обращение во всех письмах — без имени (Letter имени не содержит вовсе:
// письма уходят и на неподтверждённые адреса, см. templates.go).
func TestTemplatesGreetWithoutName(t *testing.T) {
	l := Letter{Email: "ivan@example.com", Link: "https://app.example/x#token=t", NewEmail: "new@example.com"}
	for name, build := range map[string]func(Letter) (Message, error){
		"VerifyEmail": VerifyEmail, "ResetPassword": ResetPassword,
		"ChangeEmail": ChangeEmail, "EmailChangeNotice": EmailChangeNotice,
	} {
		msg, err := build(l)
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if !strings.HasPrefix(msg.Text, "Здравствуйте!\n") || !strings.Contains(msg.HTML, "<p>Здравствуйте!</p>") {
			t.Errorf("%s: обращение:\n%s", name, msg.Text)
		}
	}
}

// Новый адрес в уведомлении — только если он передан (прежний адрес
// подтверждён); иначе «на другой адрес».
func TestEmailChangeNoticeNewEmail(t *testing.T) {
	with, err := EmailChangeNotice(Letter{Email: "old@example.com", NewEmail: "new@example.com"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(with.Text, "с old@example.com на new@example.com.") || !strings.Contains(with.HTML, "на new@example.com.") {
		t.Fatalf("с новым адресом:\n%s", with.Text)
	}
	without, err := EmailChangeNotice(Letter{Email: "old@example.com"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(without.Text, "с old@example.com на другой адрес.") || !strings.Contains(without.HTML, "на другой адрес.") {
		t.Fatalf("без нового адреса:\n%s", without.Text)
	}
}

// blockingMailer ждёт сигнала, прежде чем «отправить» письмо.
type blockingMailer struct {
	release chan struct{}
	mu      sync.Mutex
	sent    int
}

func (m *blockingMailer) Send(ctx context.Context, _ Message) error {
	select {
	case <-m.release:
	case <-ctx.Done():
		return ctx.Err()
	}
	m.mu.Lock()
	m.sent++
	m.mu.Unlock()
	return nil
}

func TestBackgroundWait(t *testing.T) {
	m := &blockingMailer{release: make(chan struct{})}
	b := NewBackground(m, slog.New(slog.DiscardHandler), time.Minute)
	b.Send(Message{To: "a@example.com"})
	b.Send(Message{To: "b@example.com"})

	// Пока письма «в отправке», Wait с коротким сроком возвращает ошибку контекста.
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	if err := b.Wait(ctx); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Wait: %v", err)
	}

	close(m.release)
	if err := b.Wait(context.Background()); err != nil {
		t.Fatal(err)
	}
	if m.sent != 2 {
		t.Fatalf("отправлено %d", m.sent)
	}
}

// После Close новые письма не запускаются (и не нарушают контракт
// WaitGroup, даже если Send идёт одновременно с Wait), уже начатые — дожидаются.
func TestBackgroundClose(t *testing.T) {
	var buf bytes.Buffer
	var logMu sync.Mutex
	logger := slog.New(slog.NewTextHandler(&lockedWriter{w: &buf, mu: &logMu}, nil))
	m := &blockingMailer{release: make(chan struct{})}
	b := NewBackground(m, logger, time.Minute)
	b.Send(Message{To: "a@example.com"})
	b.Close()
	b.Close() // повторный вызов безопасен

	// Отправки после Close — одновременно с Wait (сценарий Shutdown по таймауту).
	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() {
			b.Send(Message{To: "late@example.com", Text: "secret-token"}, slog.String("kind", "reset_password"))
		})
	}
	waitErr := make(chan error, 1)
	go func() { waitErr <- b.Wait(context.Background()) }()
	wg.Wait()
	close(m.release)
	if err := <-waitErr; err != nil {
		t.Fatal(err)
	}
	if m.sent != 1 {
		t.Fatalf("отправлено %d, ожидалось 1 (до Close)", m.sent)
	}
	logMu.Lock()
	out := buf.String()
	logMu.Unlock()
	if strings.Count(out, "mail: dropped, sender closed") != 10 || !strings.Contains(out, "kind=reset_password") ||
		strings.Contains(out, "secret-token") || strings.Contains(out, "late@example.com") {
		t.Fatalf("лог: %s", out)
	}
}

type lockedWriter struct {
	w  io.Writer
	mu *sync.Mutex
}

func (l *lockedWriter) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.w.Write(p)
}

func TestBackgroundLogsErrorWithoutBody(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&buf, nil))
	b := NewBackground(failingMailer{}, logger, time.Second)
	b.Send(Message{To: "a@example.com", Text: "secret-token"}, slog.String("kind", "verify_email"))
	_ = b.Wait(context.Background())
	out := buf.String()
	if !strings.Contains(out, "mail: send failed") || !strings.Contains(out, "kind=verify_email") || strings.Contains(out, "secret-token") {
		t.Fatalf("лог: %s", out)
	}
}

type failingMailer struct{}

func (failingMailer) Send(context.Context, Message) error { return errors.New("connection refused") }

// fakeOptions — поведение тестового SMTP-сервера.
type fakeOptions struct {
	implicitTLS bool // TLS с первого байта (порт 465)
	startTLS    bool // предлагать STARTTLS в ответе EHLO
	auth        bool // предлагать AUTH PLAIN
}

// transcript — что сервер увидел за сеанс: команды по строке (данные письма
// дописаны после DATA) и для каждой команды — шла ли она по TLS.
type transcript struct {
	lines []string
	tls   []bool
}

func (tr transcript) String() string { return strings.Join(tr.lines, "\n") }

// find — была ли команда с префиксом prefix и шла ли она по TLS.
func (tr transcript) find(prefix string) (seen, overTLS bool) {
	for i, l := range tr.lines {
		if strings.HasPrefix(l, prefix) {
			return true, tr.tls[i]
		}
	}
	return false, false
}

// fakeSMTP — минимальный SMTP-сервер: принимает один сеанс и по его окончании
// (QUIT или разрыв) отдаёт протокол в канал. Проверяет, что SMTP.Send говорит
// по протоколу, передаёт письмо целиком и когда включает TLS.
func fakeSMTP(t *testing.T, opts fakeOptions) (addr string, roots *x509.CertPool, got <-chan transcript) {
	t.Helper()
	cert, roots := testCertificate(t)
	tlsCfg := &tls.Config{Certificates: []tls.Certificate{cert}}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	ch := make(chan transcript, 1)
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			return
		}
		var tr transcript
		defer func() { ch <- tr }()
		isTLS := opts.implicitTLS
		if isTLS {
			conn = tls.Server(conn, tlsCfg)
		}
		defer func() { conn.Close() }()
		tp := textproto.NewConn(conn)
		_ = tp.PrintfLine("220 fake ESMTP")
		for {
			line, err := tp.ReadLine()
			if err != nil {
				return
			}
			tr.lines = append(tr.lines, line)
			tr.tls = append(tr.tls, isTLS)
			switch strings.ToUpper(strings.SplitN(line, " ", 2)[0]) {
			case "EHLO":
				_ = tp.PrintfLine("250-fake")
				if opts.startTLS && !isTLS {
					_ = tp.PrintfLine("250-STARTTLS")
				}
				if opts.auth {
					_ = tp.PrintfLine("250-AUTH PLAIN")
				}
				_ = tp.PrintfLine("250 8BITMIME")
			case "STARTTLS":
				_ = tp.PrintfLine("220 ready")
				tc := tls.Server(conn, tlsCfg)
				if err := tc.Handshake(); err != nil {
					return
				}
				conn, isTLS = tc, true
				tp = textproto.NewConn(conn)
			case "AUTH":
				_ = tp.PrintfLine("235 ok")
			case "MAIL", "RCPT":
				_ = tp.PrintfLine("250 ok")
			case "DATA":
				_ = tp.PrintfLine("354 go ahead")
				b, err := tp.ReadDotBytes()
				if err != nil {
					return
				}
				tr.lines = append(tr.lines, string(b))
				tr.tls = append(tr.tls, isTLS)
				_ = tp.PrintfLine("250 queued")
			case "QUIT":
				_ = tp.PrintfLine("221 bye")
				return
			default:
				_ = tp.PrintfLine("502 unknown")
			}
		}
	}()
	return ln.Addr().String(), roots, ch
}

// testCertificate — самоподписанный сертификат на 127.0.0.1 (как у
// httptest.NewTLSServer) и пул доверенных корней, в котором он есть.
func testCertificate(t *testing.T) (tls.Certificate, *x509.CertPool) {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "fake smtp"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(time.Hour),
		IPAddresses:           []net.IP{net.ParseIP("127.0.0.1")},
		KeyUsage:              x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
		IsCA:                  true,
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	leaf, err := x509.ParseCertificate(der)
	if err != nil {
		t.Fatal(err)
	}
	roots := x509.NewCertPool()
	roots.AddCert(leaf)
	return tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key, Leaf: leaf}, roots
}

// sendTo запускает fakeSMTP и отправляет в него письмо; s — настройки без
// адреса сервера. Возвращает ошибку Send и протокол сеанса.
func sendTo(t *testing.T, opts fakeOptions, s SMTP, msg Message) (error, transcript) {
	t.Helper()
	addr, roots, got := fakeSMTP(t, opts)
	s.Host, s.Port, _ = net.SplitHostPort(addr)
	s.rootCAs = roots
	if s.From.Address == "" {
		s.From = testFrom
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := s.Send(ctx, msg)
	select {
	case tr := <-got:
		return err, tr
	case <-time.After(5 * time.Second):
		t.Fatal("сервер не закончил сеанс")
		return nil, transcript{}
	}
}

func TestSMTPSend(t *testing.T) {
	msg, _ := VerifyEmail(Letter{Email: "ivan@example.com", Link: "http://x/verify-email#token=t"})
	err, tr := sendTo(t, fakeOptions{}, SMTP{TLS: TLSNone, EHLOName: "app.example.com"}, msg)
	if err != nil {
		t.Fatal(err)
	}
	data := tr.String()
	if !strings.Contains(data, "MAIL FROM:<no-reply@example.com>") || !strings.Contains(data, "RCPT TO:<ivan@example.com>") {
		t.Fatalf("конверт: %s", data)
	}
	// EHLO — с именем хоста API, а не «localhost» по умолчанию net/smtp.
	if tr.lines[0] != "EHLO app.example.com" {
		t.Fatalf("приветствие: %q", tr.lines[0])
	}
	m, err := mail.ReadMessage(bufio.NewReader(strings.NewReader(data[strings.Index(data, "From:"):])))
	if err != nil {
		t.Fatal(err)
	}
	if m.Header.Get("To") != "<ivan@example.com>" {
		t.Fatalf("письмо: %v", m.Header)
	}
}

// Адрес в угловых скобках или с именем: в конверт и в To уходит только адрес.
func TestSMTPSendUsesParsedRecipient(t *testing.T) {
	for _, to := range []string{"<ivan@example.com>", "Иван <ivan@example.com>"} {
		err, tr := sendTo(t, fakeOptions{}, SMTP{TLS: TLSNone}, Message{To: to, Subject: "x", Text: "x", HTML: "x"})
		if err != nil {
			t.Fatal(err)
		}
		data := tr.String()
		if !strings.Contains(data, "RCPT TO:<ivan@example.com>\n") || !strings.Contains(data, "\nTo: <ivan@example.com>\n") {
			t.Fatalf("%s: %q", to, data)
		}
	}
}

var plainMsg = Message{To: "ivan@example.com", Subject: "x", Text: "x", HTML: "x"}

// starttls: пароль и письмо — только после STARTTLS, сертификат проверяется,
// EHLO повторяется по защищённому каналу с тем же именем.
func TestSMTPSendStartTLS(t *testing.T) {
	err, tr := sendTo(t, fakeOptions{startTLS: true, auth: true},
		SMTP{TLS: TLSStartTLS, Username: "u", Password: "secret", EHLOName: "app.example.com"}, plainMsg)
	if err != nil {
		t.Fatal(err)
	}
	if seen, overTLS := tr.find("AUTH "); !seen || !overTLS {
		t.Fatalf("AUTH: был %v, по TLS %v\n%s", seen, overTLS, tr)
	}
	if seen, overTLS := tr.find("MAIL FROM:"); !seen || !overTLS {
		t.Fatalf("MAIL FROM: был %v, по TLS %v", seen, overTLS)
	}
	ehlos := 0
	for _, l := range tr.lines {
		if l == "EHLO app.example.com" {
			ehlos++
		}
	}
	if ehlos != 2 {
		t.Fatalf("EHLO до и после STARTTLS: %d\n%s", ehlos, tr)
	}
}

// starttls, а сервер (или посредник, вырезавший его из ответа) STARTTLS
// не предлагает: ошибка, ни пароль, ни письмо не отправлены.
func TestSMTPSendStartTLSRequired(t *testing.T) {
	err, tr := sendTo(t, fakeOptions{auth: true},
		SMTP{TLS: TLSStartTLS, Username: "u", Password: "secret"}, plainMsg)
	if err == nil || !strings.Contains(err.Error(), "STARTTLS") {
		t.Fatalf("Send: %v", err)
	}
	for _, cmd := range []string{"AUTH", "MAIL", "RCPT", "DATA"} {
		if seen, _ := tr.find(cmd); seen {
			t.Fatalf("%s отправлен без TLS:\n%s", cmd, tr)
		}
	}
}

// Сертификат, которому клиент не доверяет: STARTTLS не проходит, пароль не уходит.
func TestSMTPSendStartTLSUntrustedCertificate(t *testing.T) {
	addr, _, got := fakeSMTP(t, fakeOptions{startTLS: true, auth: true})
	host, port, _ := net.SplitHostPort(addr)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	// rootCAs не задан — системные корни, самоподписанного в них нет.
	err := SMTP{Host: host, Port: port, From: testFrom, TLS: TLSStartTLS, Username: "u", Password: "secret"}.Send(ctx, plainMsg)
	if err == nil {
		t.Fatal("недоверенный сертификат принят")
	}
	if seen, _ := (<-got).find("AUTH"); seen {
		t.Fatal("AUTH отправлен")
	}
}

// Неявный TLS (порт 465): весь сеанс, включая вход, — по TLS.
func TestSMTPSendImplicitTLS(t *testing.T) {
	err, tr := sendTo(t, fakeOptions{implicitTLS: true, auth: true},
		SMTP{TLS: TLSImplicit, Username: "u", Password: "secret", EHLOName: "app.example.com"}, plainMsg)
	if err != nil {
		t.Fatal(err)
	}
	if tr.lines[0] != "EHLO app.example.com" || !tr.tls[0] {
		t.Fatalf("приветствие: %q, TLS %v", tr.lines[0], tr.tls[0])
	}
	if seen, overTLS := tr.find("AUTH "); !seen || !overTLS {
		t.Fatalf("AUTH: был %v, по TLS %v", seen, overTLS)
	}
	if !strings.Contains(tr.String(), "RCPT TO:<ivan@example.com>") {
		t.Fatalf("письмо не дошло:\n%s", tr)
	}
}

// none: STARTTLS не выполняется, даже если предложен (Mailpit с сертификатом
// не сломает разработку), а с логином отправка отказывает до соединения.
func TestSMTPSendNone(t *testing.T) {
	err, tr := sendTo(t, fakeOptions{startTLS: true}, SMTP{TLS: TLSNone}, plainMsg)
	if err != nil {
		t.Fatal(err)
	}
	if seen, _ := tr.find("STARTTLS"); seen {
		t.Fatal("STARTTLS в режиме none")
	}

	err = SMTP{Host: "127.0.0.1", Port: "1", From: testFrom, TLS: TLSNone, Username: "u", Password: "p"}.
		Send(context.Background(), plainMsg)
	if err == nil || !strings.Contains(err.Error(), "без TLS") {
		t.Fatalf("вход без TLS: %v", err)
	}
	// Нулевое значение режима — ошибка, а не молчаливый открытый канал.
	if err := (SMTP{Host: "127.0.0.1", Port: "1", From: testFrom}).Send(context.Background(), plainMsg); err == nil {
		t.Fatal("пустой режим TLS принят")
	}
}

// Адрес с не-ASCII символами без SMTPUTF8 не отправить — отказ до соединения.
func TestSMTPSendRejectsNonASCIIAddress(t *testing.T) {
	for _, to := range []string{"иван@example.com", "ivan@почта.рф"} {
		err := SMTP{Host: "127.0.0.1", Port: "1", From: testFrom, TLS: TLSNone}.
			Send(context.Background(), Message{To: to, Subject: "x"})
		if !errors.Is(err, ErrUnsupportedAddress) {
			t.Fatalf("%s: %v", to, err)
		}
	}
}

func TestSMTPSendRespectsContext(t *testing.T) {
	// Сервер принимает соединение и молчит: без учёта ctx Send висел бы вечно.
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	go func() {
		conn, err := ln.Accept()
		if err == nil {
			defer conn.Close()
			time.Sleep(5 * time.Second)
		}
	}()
	host, port, _ := net.SplitHostPort(ln.Addr().String())
	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	start := time.Now()
	err = SMTP{Host: host, Port: port, From: testFrom, TLS: TLSNone}.Send(ctx, Message{To: "a@example.com", Subject: "x"})
	if err == nil || time.Since(start) > 3*time.Second {
		t.Fatalf("Send: %v за %v", err, time.Since(start))
	}
}
