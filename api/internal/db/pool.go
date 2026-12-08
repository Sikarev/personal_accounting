package db

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// ConfigurePool задаёт параметры соединений пула, общие для API и тестов.
//
// plan_cache_mode = force_custom_plan. pgx по умолчанию готовит каждый запрос
// (PREPARE) и выполняет подготовленный; после пяти выполнений Postgres может
// перейти на общий (generic) план, построенный без значений параметров. Для
// наших запросов он бывает на порядок хуже: условия вида
// «cardinality(@account_ids) = 0 OR …» и диапазон дат без значений не дают
// оценить выборку, и, например, отчёт по категориям за год шёл ~240 мс
// вместо ~25 (нагрузочная проверка, docs/load-testing.md). Свой план на каждое
// выполнение стоит доли миллисекунды–пары миллисекунд планирования — дешевле
// одного плохого плана.
func ConfigurePool(cfg *pgxpool.Config) {
	cfg.ConnConfig.RuntimeParams["plan_cache_mode"] = "force_custom_plan"
}

// NewPool открывает пул по строке подключения с параметрами ConfigurePool.
func NewPool(ctx context.Context, url string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, err
	}
	ConfigurePool(cfg)
	return pgxpool.NewWithConfig(ctx, cfg)
}
