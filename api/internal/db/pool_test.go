package db_test

import (
	"context"
	"testing"

	"personal-accounting/api/internal/testdb"
)

// Пул тестов настроен через db.ConfigurePool, как пул API: подготовленные
// запросы не переходят на общий план (см. pool.go).
func TestPoolForcesCustomPlans(t *testing.T) {
	var mode string
	if err := testdb.Pool(t).QueryRow(context.Background(), `SHOW plan_cache_mode`).Scan(&mode); err != nil {
		t.Fatal(err)
	}
	if mode != "force_custom_plan" {
		t.Errorf("plan_cache_mode = %q, ждали force_custom_plan", mode)
	}
}
