"""Свой subset шрифта Inter: src/app/fonts/ (результат коммитится).

Запуск из web/ (нужен Python 3.10+ и fonttools — только для этого скрипта, приложению
он не нужен):

    python -m pip install "fonttools[woff]==4.69.1"
    python scripts/subset-font.py

Пишет inter-latin.woff2, inter-cyrillic.woff2, inter.css (@font-face с unicode-range) и
OFL.txt. Когда перезапускать: в интерфейсе (словарь ru.ts, форматтеры, компоненты)
появился символ вне кириллицы и базовой латиницы — стрелка, математический знак, символ
валюты. Скрипт сам собирает символы из web/src и печатает те, которых нет в Inter (их
браузер покажет системным шрифтом). Добавили preload нового файла — и в index.html.

Почему свой subset, а не @fontsource-variable/inter: пакет делит шрифт на подмножества
Google Fonts, и знак ₽ лежит только в latin-ext (~85 КБ) — интерфейс на русском качал три
файла, ~152 КБ. Здесь — только то, что нужно, ~66 КБ.

Почему два файла, а не один: в одном файле браузер применяет кернинг Inter между
кириллицей и знаками препинания («т.», «т…») — у файлов fontsource он терялся на границе
файлов. Один файл сдвигает текст на 1–2 пикселя примерно на 40 экранах (проверено
e2e-скриншотами); разделение по той же границе, что у Google Fonts, сохраняет вид
пиксель в пиксель ценой ~5 КБ и второго параллельного запроса (оба файла — в preload).
Объединить: CYRILLIC_FILE = LATIN_FILE, убрать второй preload, переснять эталоны.

Исходник — Inter 4.001 из репозитория google/fonts (тот же файл, из которого собраны
подмножества fontsource: версия git-66647c0bb), зафиксирован по коммиту и SHA-256.
Лицензия — SIL OFL 1.1, рядом со шрифтом (src/app/fonts/OFL.txt).
"""

import hashlib
import io
import pathlib
import sys
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

COMMIT = 'e1d6480102fed30739fead0faee463101f892c8f'
SOURCE_URL = f'https://raw.githubusercontent.com/google/fonts/{COMMIT}/ofl/inter/Inter%5Bopsz,wght%5D.ttf'
SOURCE_SHA256 = '29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031'
LICENSE_URL = f'https://raw.githubusercontent.com/google/fonts/{COMMIT}/ofl/inter/OFL.txt'

WEB = pathlib.Path(__file__).resolve().parent.parent
SRC = WEB / 'src'
OUT_DIR = SRC / 'app' / 'fonts'
LATIN_FILE = 'inter-latin.woff2'
CYRILLIC_FILE = 'inter-cyrillic.woff2'


def ranges(spec: str) -> set[int]:
    """'U+0000-00FF,U+0131' → множество кодов (формат unicode-range из CSS)."""
    out: set[int] = set()
    for part in spec.split(','):
        lo, _, hi = part.strip().removeprefix('U+').partition('-')
        out.update(range(int(lo, 16), int(hi or lo, 16) + 1))
    return out


# Базовый набор — ровно символы подмножеств latin и cyrillic Google Fonts, которые
# интерфейс грузил раньше (@fontsource-variable/inter 5.x): так текст пользователя
# (названия, комментарии) покрыт не хуже, чем было. Это фактическое содержимое файлов,
# а не их unicode-range: диапазон U+2000-206F в файле latin заполнен не целиком. Лишний
# символ меняет вид: например, U+2010 — им браузер рисует дефис переноса (hyphens: auto),
# а без него в шрифте — обычным «-», другой ширины.
LATIN = ranges(
    'U+0020-007E,U+00A0-00AC,U+00AE-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,'
    'U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+2002,U+2009,U+200B,U+2013-2014,'
    'U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2122,'
    'U+2191,U+2193,U+2212,U+FEFF'
)
CYRILLIC = ranges('U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116')
# Символы валют справочника (api/migrations: RUB ₽, USD $, EUR €) — приходят из API,
# в исходниках web их может не быть.
CURRENCIES = {ord('₽'), ord('$'), ord('€')}

# Символы интерфейса, которые пока остаются системному шрифту — как было до своего subset
# (в подмножествах fontsource их не было, браузер брал их из system-ui). В Inter они есть,
# но их включение меняет вид «≈ 209 006 ₽» в итоге счетов и «Карта → Наличные» у
# переводов — 13 e2e-скриншотов в 4 проектах (chore/web-performance). Убрать отсюда —
# и переснять эталоны: `pnpm test:e2e:update`, дифф смотреть глазами.
KEEP_SYSTEM_FONT = {ord('→'), ord('≈')}

# OpenType-фичи сверх набора fonttools по умолчанию (kern, mark, calt, locl, frac…):
# tnum — табличные цифры у сумм (Money, AmountInput: font-variant-numeric: tabular-nums),
# pnum — пропорциональные (были в подмножествах fontsource, пусть остаются).
EXTRA_FEATURES = ['tnum', 'pnum']


def is_cyrillic(c: int) -> bool:
    """Блоки Cyrillic и Cyrillic Supplement, «№» и знак ударения — как у Google Fonts."""
    return 0x0400 <= c <= 0x052F or c in (0x2116, 0x0301)


def used_chars() -> set[int]:
    """Все символы из исходников web/src, кроме сгенерированного клиента API и юнит-тестов.

    Берём файлы целиком, с комментариями: так не пропустим символ в шаблонной строке
    или JSX; лишние символы из комментариев стоят единицы байт. Юнит-тесты — нет: в них
    нарочно встречаются символы, которых интерфейс не показывает (узкий неразрывный
    пробел U+202F — проверка нормализации ввода).
    """
    chars: set[int] = set()
    for path in SRC.rglob('*'):
        if path.suffix not in {'.ts', '.tsx', '.css'} or 'generated' in path.parts:
            continue
        if path.name.endswith('.test.ts'):
            continue
        chars.update(ord(ch) for ch in path.read_text(encoding='utf-8'))
    # Управляющие символы (перевод строки и т. п.) глифов не имеют.
    return {c for c in chars if c >= 0x20}


def subset_font(source: bytes, unicodes: set[int]) -> TTFont:
    # recalcTimestamp=False: дата в head — из исходника, а не «сейчас»; иначе каждый запуск
    # давал бы новые байты (и новый хеш в имени файла сборки) при том же содержимом.
    font = TTFont(io.BytesIO(source), recalcTimestamp=False)
    options = subset.Options()
    options.flavor = 'woff2'
    options.layout_features = [*options.layout_features, *EXTRA_FEATURES]
    # Записи name, на которые ссылаются оси вариаций (fvar, STAT), subsetter сохраняет сам.
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=sorted(unicodes))
    subsetter.subset(font)
    font.flavor = 'woff2'
    return font


def unicode_range(codes: set[int]) -> str:
    """{0x41, 0x42, 0x43, 0x45} → 'U+0041-0043, U+0045'."""
    parts: list[list[int]] = []
    for c in sorted(codes):
        if parts and c == parts[-1][-1] + 1:
            parts[-1].append(c)
        else:
            parts.append([c])
    return ', '.join(f'U+{r[0]:04X}' + (f'-{r[-1]:04X}' if len(r) > 1 else '') for r in parts)


CSS_HEADER = """/*
 * Сгенерировано scripts/subset-font.py — не править руками (README → «Шрифт»).
 *
 * Inter — локально, а не с Google Fonts (ux.md §2: 152-ФЗ): кириллица, латиница, знаки
 * интерфейса и ₽. Имя семейства — прежнее, 'Inter Variable' (theme.ts); ось веса целиком.
 * unicode-range — точный состав файла: символ вне обоих файлов браузер возьмёт из
 * следующего шрифта стека (system-ui). Оба файла нужны любому экрану на русском и
 * качаются заранее (<link rel="preload"> в index.html), swap — текст виден сразу.
 */
"""


def css(faces: list[tuple[str, set[int]]]) -> str:
    blocks = [
        '@font-face {\n'
        "  font-family: 'Inter Variable';\n"
        '  font-style: normal;\n'
        '  font-display: swap;\n'
        '  font-weight: 100 900;\n'
        f"  src: url('./{name}') format('woff2');\n"
        f'  unicode-range: {unicode_range(codes)};\n'
        '}\n'
        for name, codes in faces
    ]
    return CSS_HEADER + '\n'.join(blocks)


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=60) as resp:
        return resp.read()


def main() -> None:
    # Консоль Windows по умолчанию в cp1251 — без этого print падает на «⋮» и т. п.
    sys.stdout.reconfigure(encoding='utf-8')
    source = fetch(SOURCE_URL)
    digest = hashlib.sha256(source).hexdigest()
    if digest != SOURCE_SHA256:
        sys.exit(f'SHA-256 исходника не совпал: {digest} — файл в google/fonts подменён?')

    font = TTFont(io.BytesIO(source), recalcTimestamp=False)
    # Ось opsz (оптический размер) приложению не нужна: фиксируем значение по умолчанию
    # (14), как у подмножеств Google Fonts/fontsource. Ось wght остаётся целиком (100–900):
    # интерфейс использует 400–700, а сужение диапазона пересчитало бы промежуточные
    # начертания — пиксели разошлись бы с прежним шрифтом.
    font = instancer.instantiateVariableFont(font, {'opsz': 14})
    # Пересохранение: после instancer таблица gvar в памяти неполная (ленивая загрузка),
    # и subsetter на ней падает с KeyError.
    buf = io.BytesIO()
    font.save(buf)
    instance = buf.getvalue()

    cmap = TTFont(io.BytesIO(instance)).getBestCmap()
    used = used_chars() | CURRENCIES
    missing = sorted(c for c in used if c not in cmap and c > 0x7E)
    # Кириллица — в своём файле (как у Google Fonts), всё остальное — в латинском.
    cyrillic = {c for c in CYRILLIC | used if c in cmap and is_cyrillic(c)}
    latin = {c for c in LATIN | used if c in cmap and not is_cyrillic(c)} - KEEP_SYSTEM_FONT
    files = {LATIN_FILE: latin}
    files[CYRILLIC_FILE] = files.get(CYRILLIC_FILE, set()) | cyrillic

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, unicodes in files.items():
        out = OUT_DIR / name
        part = subset_font(instance, unicodes)
        part.save(out)
        print(f'{out.relative_to(WEB)}: {out.stat().st_size / 1000:.1f} КБ, '
              f'{len(part.getBestCmap())} символов, {len(part.getGlyphOrder())} глифов')

    (OUT_DIR / 'inter.css').write_text(css(list(files.items())), encoding='utf-8', newline='\n')
    (OUT_DIR / 'OFL.txt').write_bytes(fetch(LICENSE_URL))
    if KEEP_SYSTEM_FONT:
        print("Оставлены системному шрифту (KEEP_SYSTEM_FONT):", " ".join(chr(c) for c in sorted(KEEP_SYSTEM_FONT)))
    if missing:
        print('Нет в Inter (покажет системный шрифт):',
              ' '.join(f'{chr(c)} U+{c:04X}' for c in missing))


if __name__ == '__main__':
    main()
