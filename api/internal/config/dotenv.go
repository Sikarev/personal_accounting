package config

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// LoadDotEnv переносит в окружение процесса переменные из файла .env в корне
// репозитория — того же файла, что читает docker compose. Вызывается первым
// делом в каждой команде cmd/*, до Load. Возвращает путь прочитанного файла
// или "", если файл не читался.
//
// Правила:
//   - переменная, уже заданная в окружении (даже пустой), важнее .env: разовый
//     запуск вида `API_ADDR=:8091 go run ./cmd/api` продолжает работать;
//   - при APP_ENV=production в окружении файл не читается: на сервере настройки
//     задаёт окружение, и забытый там .env не должен их тихо подменять;
//   - корень репозитория — ближайшая вверх от рабочей папки папка с .git
//     (в git worktree это файл, а не папка). Вне репозитория .env не ищется.
//
// Тесты (go test) .env не читают — их настройки не должны зависеть от
// локального файла.
func LoadDotEnv() (string, error) {
	if os.Getenv("APP_ENV") == EnvProduction {
		return "", nil
	}
	wd, err := os.Getwd()
	if err != nil {
		return "", err
	}
	root, ok := repoRoot(wd)
	if !ok {
		return "", nil
	}
	path := filepath.Join(root, ".env")
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	vars, err := parseDotEnv(data)
	if err != nil {
		return "", fmt.Errorf("%s: %w", path, err)
	}
	for k, v := range vars {
		// LookupEnv, а не Getenv: так отличаем «не задана» от «задана пустой».
		if _, set := os.LookupEnv(k); set {
			continue
		}
		if err := os.Setenv(k, v); err != nil {
			return "", fmt.Errorf("%s: %s: %w", path, k, err)
		}
	}
	return path, nil
}

// repoRoot ищет вверх от dir папку, в которой есть .git.
func repoRoot(dir string) (string, bool) {
	for {
		if _, err := os.Stat(filepath.Join(dir, ".git")); err == nil {
			return dir, true
		}
		parent := filepath.Dir(dir)
		if parent == dir { // дошли до корня диска
			return "", false
		}
		dir = parent
	}
}

// parseDotEnv разбирает .env в том подмножестве синтаксиса docker compose,
// которое нужно проекту: строки KEY=VALUE, пустые строки и комментарии «#»,
// значение в одинарных или двойных кавычках (берётся как есть, без escape-
// последовательностей), у значения без кавычек — комментарий после « #».
// Подстановки ${VAR} не поддерживаются. Повтор ключа — побеждает последний,
// как в docker compose.
func parseDotEnv(data []byte) (map[string]string, error) {
	// PowerShell (Out-File, Set-Content -Encoding utf8) пишет UTF-8 с BOM.
	data = bytes.TrimPrefix(data, []byte{0xEF, 0xBB, 0xBF})
	vars := make(map[string]string)
	// "\r" у строк из Windows уходит в TrimSpace.
	for i, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		key = strings.TrimSpace(key)
		if !ok || key == "" || strings.ContainsAny(key, " \t") {
			return nil, fmt.Errorf("строка %d: ожидается KEY=VALUE", i+1)
		}
		value = strings.TrimSpace(value)
		if q := quote(value); q != 0 {
			end := strings.IndexByte(value[1:], q)
			if end < 0 {
				return nil, fmt.Errorf("строка %d: %s: нет закрывающей кавычки", i+1, key)
			}
			value = value[1 : end+1]
		} else if j := strings.Index(value, " #"); j >= 0 {
			value = strings.TrimSpace(value[:j])
		}
		vars[key] = value
	}
	return vars, nil
}

// quote возвращает открывающую кавычку значения или 0, если её нет.
func quote(s string) byte {
	if s != "" && (s[0] == '"' || s[0] == '\'') {
		return s[0]
	}
	return 0
}
