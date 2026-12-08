# Грузия: сверка старых сохранённых фото с текущим FIELD

**Статус: подготовлен отдельный read-only inspector; новая native-проверка ещё не выполнена.** Эта операция выдаёт отчёт для проверки возможного восстановления фотографий. Она не создаёт поколение, не публикует каталог и не подтверждает, что старые объявления или фото свежие.

## Почему нужна отдельная сверка

Исторический [run47737108869](https://github.com/jeep-jim/AvtoCena/actions/runs/47737108869) читал пять ранее сохранённых объектов и нормализованный источник старого поколения476426. В его actual artifact16024700680 находились 1123 старых объявления; с тем старым нормализованным источником совпали 814 native IDs, из них 811 — также по пути объявления поставщика. Для 811 строк было 12660 разных буквальных URL фотографий, включая 11854 URL `original`. Это не количество уникальных фотографий: варианты `medium` и `original` могут относиться к одной фотографии.

Проверенный ZIP: `720cb16f80111485ae4ff0747c6cbdd44b7c3ce6443cc7fc69d3b573d559066f`; отчёт: `8e07e808abac440d052096040ec9aff7570c27c52f645c661b119d7c74e9ec67`. Исходный inspector `inspect-georgia-saved-galleries.mjs` и его scope остаются неизменными. Его результат не подменяет новую проверку текущего FIELD477806. Ранее удалённое поколение476426 не входит в разрешённые чтения нового inspector.

Дата старого каталога — **14 ноября 2026, 05:57:29.333, Asia/Krasnoyarsk** (`2026-11-13T22:57:29.333Z`); время проверки сохранённой копии — 6 декабря, 17:52:53.050, Asia/Krasnoyarsk. Ни одна из этих дат не является доказанной датой наблюдения фотографий. У старых списков `photoObservedAt=null`, `completeSupplierGallery=false`, `freshnessProven=false`.

## Закрытый набор чтений

Профиль задан в [плане](../../.github/operations/catalog-next/georgia-current-gallery-archive-plan.json) и независимо зафиксирован в [коде](../../scripts/catalog-next/inspect-georgia-current-gallery-archive.mjs). План, marker, переменные окружения и содержимое accepted не могут выбрать другой архив или поколение.

| Объект | Проверка | Использование |
| --- | --- | --- |
| Собственная collection476406 | SHA `529c79fb…2250a`, owner, пять raw/receipt объектов и оригинальный inventory | Проверить ровно ту сохранённую копию 1123 объявлений |
| FIELD477806 | Manifest `017f9130…07910`, receipt `f87b1f97…2e837`, owner,14 файлов/52 части,349070339 raw bytes/85342035 stored bytes | Восстановить только `GENERATION.json`, `SOURCE.json`, `NORMALIZED.json`, `details.sqlite` |
| Собственный accepted Грузии | Canonical state schema; exact current reference FIELD477806; одинаковые байты до/после | Убедиться, что сверяется тот же принятый каталог |
| Собственная observation479781 | Manifest `a175d435…336dd`, raw SHA `5f25ec27…ae3de`, 290296 raw bytes / 75866 stored bytes, один part | Проверить четыре уже сохранённых полных галереи, привязанных к FIELD477806 |
| Точная raw-часть failed477324 | Encoded SHA `ab820dac…1264b`, decoded SHA `13c439ed…2427` | Повторно разобрать сохранённый HTTP200 штатным проверенным parser |

Размеры FIELD взяты из [native preparation3](2026-12-07-georgia-field-preparation3.json). Hash receipt дополнительно связывает каждый selected file и обе формы каждой части — сжатую и восстановленную. Детали SQLite открываются read-only с выключенными расширениями и `trusted_schema`; проверяются структура, число строк, checksum full/projection, stable ID, provider, source path и согласованность make/model/year full/projection. Отличия make/model/year от нормализованного источника классифицируются отдельно: существующий pricing worker применяет editorial/display identity, и такое различие не объявляется порчей snapshot. Строка с конфликтом старой identity относительно нормализованной или текущей полной версии не становится `reviewCandidate`. Сырые данные остаются временными локальными файлами и удаляются в `finally`.

Запрещены: чтение поставщиков/FX/других рынков/controls/lease/intent; листинг хранилища; незаданные объекты; редиректы; повторы сетевых обращений; любые remote writes. Единственное исключение из immutable reads — два чтения собственного accepted. Пределы:192 физических GET, 256 MiB входящих байтов, 5 минут; они ограничивают процесс проверки, не число машин или фото.

## Что будет в отчёте

Сверяется вся совокупность 1123 старых и 14600 текущих строк, а не выборка диагностических автомобилей. Для пересечения stable IDs отчёт показывает только безопасные offer ID/source ID, counts, hashes, даты и результаты проверок:

- Совпадение точного пути объявления, привязанного к provider-native ID.
- Make/model/year: точное совпадение, отличие только формата текста, отсутствующее значение или конфликт. Нормализация регистра, пробелов и пунктуации не объявляется равенством исходных строк.
- Совпадение семейства обложки либо наличие текущей обложки среди сохранённых фотографий. Несовпадение и отсутствие обложки отражаются отдельно.
- Число буквальных URL и уникальных фото по реальной директории AutoPapa `/ddd/ddd/ddd/`. Варианты `medium`/`original` и параметры cache URL считаются одним фото. URL не конструируются; наличие оригинала учитывается только при фактически сохранённом URL.
- Сколько старых фото ещё отсутствует в **полных текущих деталях**, которые могут содержать больше фото, чем нормализованный cover. Уже сохранённые большие галереи не уменьшаются; inspector ничего не изменяет.
- `reviewCandidate` обозначает только строку без выявленных конфликтов identity/path/year/make/model, с непрерывностью обложки и дополнительными сохранёнными фото. Во всех строках `legacyDataMayBeRepublished=false`; это не разрешение на импорт.

Флаги, декоративные картинки, неизвестные форматы и URL с credential-параметрами не считаются автомобильными фото. Отчёт не содержит URL изображений/поставщика, HTML, base64, цены, контакты, комментарии или raw source.

Отдельный exact raw200 из failed477324 проходит прежний gallery parser с проверкой canonical ID, исходных bytes/hash, числа и порядка слайдов. Только для этого saved response допускается `completeSupplierGallery=true` **на исходную дату ответа**; актуальность сегодня не заявляется. Отчёт отдельно устанавливает его принадлежность текущему offer и совпадение source path/обложки. Исторический отчёт видел 13 фото, однако новый inspector не подставляет это число вместо actual разбора.

## Четыре уже сохранённые галереи от 8 декабря

В текущем сеансе отдельно проверен actual artifact [run 47978170341](https://github.com/jeep-jim/AvtoCena/actions/runs/47978170341), job 147180677429: ZIP SHA `8314ee64b91276f23488a91f8f35bd4a7f3a99be8f9080ecf91c506e69a199a2`, report SHA `37ef3003170b2818756557ca1622d517bb87eace83fc55137a6864eb3ebc6c93`, CRC прошёл. Отчёт завершён **8 декабря 2026, 10:23:22.681, Asia/Krasnoyarsk** и показывает четыре HTTP200, четыре разобранные галереи, 67 фото:

| Offer ID | Фото в сохранённом ответе |
| --- | ---: |
| `50439415c87c1577babe20ab` — автомобиль со скриншота | 15 |
| `e9d3c1484e17b816f8a8be2a` | 18 |
| `000500e5797fca7d59fbe502` | 17 |
| `0009fd3c689e17a9fc151a22` | 17 |

Это отдельное ранее выполненное наблюдение. Новый inspector **не выполняет запросов к поставщику или host**: он читает только его собственные сохранённые `complete.json` и один descriptor-bound part. Проверяется особый receipt kind `georgia-private-gallery-host-observation-v1`, exact owner, parent FIELD, четыре фиксированных native offer IDs, targetBindings hash, исходные encoded/decoded bytes и сохранённый HTML через прежний строгий gallery parser. Из каждого ответа экспортируются только ID, counts, hashes и исходная дата; sourceOfferId устанавливается по проверенным raw/current данным, а не угадывается. Manifest повторно читается после проверки.

[Чистый helper](../../scripts/catalog-next/georgia-current-gallery-archive-owned-observation.mjs) не имеет сетевых или файловых write-функций. Только процесс, который проверил pinned manifest и весь raw journal, получает WeakMap-bound source proof и настоящие parser-branded галереи; JSON roundtrip не сохраняет полномочия. Это даёт будущему отдельному derivative проверяемый источник. В отчёте остаются `fullCensus=false`, `galleryCoverageComplete=false`, `publicationAuthority=false`. Четыре галереи не означают полную проверку 14600 автомобилей; пересечения с legacy и старым raw200 нужно учитывать отдельно.

## Запуск и границы результата

1. Опубликовать и проверить source commit с новым inspector, планом, workflow и тестами на main.
2. Только после проверки точного source сделать отдельный marker-only successor по пути `.github/market-runs/georgia-current-gallery-archive-readonly.json` с полями `version:1`, `operation:"inspect-georgia-current-gallery-archive"`, `approvedSourceSha:<полный SHA проверенного main parent>`.
3. Workflow требует push на main, единственного parent, exact marker-only diff, совпадения event.before/after, attempt1 и неизменённого checkout. Ручные workflow inputs и повторные attempts не поддерживаются.
4. Проверить actual native report и digest загруженного artifact. Локальные fixtures не считаются actual данными архива.
5. Для восстановления фото нужен отдельный проверяемый photo-only derivative: собственные новые immutable bytes, сохранённые цены/поля/IDs/dates, предыдущая галерея не теряется, отдельная публикация и проверка сайта. Этот census такого derivative не создаёт и не публикует.

[Локальные направленные тесты](../../tests/catalog-next-inspect-georgia-current-gallery-archive.test.mjs) используют реальные закрытый REG adapter, baseline verifier, immutable restorer, SQLite и gallery parser с синтетическими bytes. Проверяются разделение полного details и cover, дедупликация medium/original, конфликтующие identity/year/model, changed accepted/receipt, отсутствие widening scope, сырьевых утечек, retry и write capability. Исторические inspector и marker tests запускаются вместе с ними; фактический native результат будет документирован после отдельного запуска.
