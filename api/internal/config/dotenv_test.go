package config

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestParseDotEnv(t *testing.T) {
	data := "\xEF\xBB\xBF# BOM от PowerShell и комментарий\r\n" +
		"\n" +
		"PLAIN=value\r\n" +
		"  SPACED = with spaces inside  \n" +
		"MAIL_FROM=Домашняя бухгалтерия <no-reply@localhost>\n" +
		"COMMENTED=value # комментарий\n" +
		"HASH=a#b\n" +
		"DOUBLE=\"in quotes # not a comment\"\n" +
		"SINGLE='$NOT_EXPANDED'\n" +
		"EMPTY=\n" +
		"URL=postgres://u:p@localhost:5432/db?sslmode=disable\n" +
		"DUP=first\n" +
		"DUP=second\n"
	got, err := parseDotEnv([]byte(data))
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]string{
		"PLAIN":     "value",
		"SPACED":    "with spaces inside",
		"MAIL_FROM": "Домашняя бухгалтерия <no-reply@localhost>",
		"COMMENTED": "value",
		"HASH":      "a#b",
		"DOUBLE":    "in quotes # not a comment",
		"SINGLE":    "$NOT_EXPANDED",
		"EMPTY":     "",
		"URL":       "postgres://u:p@localhost:5432/db?sslmode=disable",
		"DUP":       "second", // как в docker compose: побеждает последний
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q\nwant %q", got, want)
	}
}

func TestParseDotEnvErrors(t *testing.T) {
	for _, line := range []string{
		"NO_EQUALS",
		"=value",
		"TWO WORDS=value",
		"OPEN=\"unterminated",
	} {
		if _, err := parseDotEnv([]byte(line)); err == nil {
			t.Errorf("%q: ошибка не возвращена", line)
		}
	}
}

// repoWithDotEnv создаёт временный «репозиторий» с .env и переходит
// в его подпапку api/, как при `go run ./cmd/api`.
func repoWithDotEnv(t *testing.T, content string) string {
	t.Helper()
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, ".git"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, ".env"), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(root, "api"), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Chdir(filepath.Join(root, "api"))
	return root
}

// unsetAfter убирает переменные, которые LoadDotEnv выставил через os.Setenv:
// t.Setenv восстанавливает только то, что задавал сам.
func unsetAfter(t *testing.T, keys ...string) {
	t.Cleanup(func() {
		for _, k := range keys {
			_ = os.Unsetenv(k)
		}
	})
}

func TestLoadDotEnv(t *testing.T) {
	t.Setenv("APP_ENV", "")
	root := repoWithDotEnv(t,
		"PA_DOTENV_FROM_FILE=file\nPA_DOTENV_IN_ENV=file\nPA_DOTENV_EMPTY_IN_ENV=file\n")
	unsetAfter(t, "PA_DOTENV_FROM_FILE")
	t.Setenv("PA_DOTENV_IN_ENV", "env")
	t.Setenv("PA_DOTENV_EMPTY_IN_ENV", "")

	path, err := LoadDotEnv()
	if err != nil {
		t.Fatal(err)
	}
	if want := filepath.Join(root, ".env"); path != want {
		t.Fatalf("path = %q, want %q", path, want)
	}
	if v := os.Getenv("PA_DOTENV_FROM_FILE"); v != "file" {
		t.Errorf("PA_DOTENV_FROM_FILE = %q: значение из .env не применено", v)
	}
	// Окружение важнее .env — в том числе явно пустая переменная.
	if v := os.Getenv("PA_DOTENV_IN_ENV"); v != "env" {
		t.Errorf("PA_DOTENV_IN_ENV = %q: .env перекрыл окружение", v)
	}
	if v := os.Getenv("PA_DOTENV_EMPTY_IN_ENV"); v != "" {
		t.Errorf("PA_DOTENV_EMPTY_IN_ENV = %q: .env перекрыл пустую переменную окружения", v)
	}
}

func TestLoadDotEnvSkippedInProduction(t *testing.T) {
	t.Setenv("APP_ENV", EnvProduction)
	repoWithDotEnv(t, "PA_DOTENV_PROD=file\n")
	unsetAfter(t, "PA_DOTENV_PROD")

	path, err := LoadDotEnv()
	if err != nil {
		t.Fatal(err)
	}
	if path != "" {
		t.Fatalf("в production прочитан %q", path)
	}
	if _, set := os.LookupEnv("PA_DOTENV_PROD"); set {
		t.Fatal("в production переменная из .env попала в окружение")
	}
}

func TestLoadDotEnvInvalidFile(t *testing.T) {
	t.Setenv("APP_ENV", "")
	repoWithDotEnv(t, "PA_DOTENV_OK=1\nбез знака равенства\n")
	unsetAfter(t, "PA_DOTENV_OK")

	if _, err := LoadDotEnv(); err == nil {
		t.Fatal("ошибка в .env не возвращена")
	}
	// Файл с ошибкой не применяется частично.
	if _, set := os.LookupEnv("PA_DOTENV_OK"); set {
		t.Fatal("часть файла с ошибкой применена")
	}
}

func TestLoadDotEnvNoFile(t *testing.T) {
	t.Setenv("APP_ENV", "")
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, ".git"), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Chdir(root)
	path, err := LoadDotEnv()
	if err != nil || path != "" {
		t.Fatalf("path = %q, err = %v: без .env ожидалось пусто без ошибки", path, err)
	}
}

func TestRepoRoot(t *testing.T) {
	root := t.TempDir()
	deep := filepath.Join(root, "api", "cmd", "api")
	if err := os.MkdirAll(deep, 0o755); err != nil {
		t.Fatal(err)
	}
	// В git worktree .git — файл со ссылкой на основной репозиторий.
	if err := os.WriteFile(filepath.Join(root, ".git"), []byte("gitdir: elsewhere\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	got, ok := repoRoot(deep)
	if !ok || got != root {
		t.Fatalf("repoRoot = %q, %v; want %q", got, ok, root)
	}
}
