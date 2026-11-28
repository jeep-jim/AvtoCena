# Текущий шаг

Checkpoint: **29.11.2026, 06:54, Asia/Krasnoyarsk**. [Выпуск Японии №51](https://github.com/jeep-jim/AvtoCena/actions/runs/46201736897) остановился **до staging, reservation, активации кандидата и живой проверки**: обязательный cleanup вернул `proof_invalid`, конкретное нарушенное условие пока неизвестно. Runtime **b2c4ef7cf48e76429e2f818f411420574778785c** не принят. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [выпуск №38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595).

## Подтверждённый результат №51

- [CI95](https://github.com/jeep-jim/AvtoCena/actions/runs/46201174236) точного controller **0b4c6bd5494c8d605db1dcdcadff07339e58ecca** прошёл: **1990/1990 controller, 841/841 native в 86 файлах**, 0 fail/skip, web/engine typecheck. Все обязательные шаги **5–17** — success. Offline pagination fixture подтвердил **12 случаев** на ширинах **390/1440**, все 14 checks — true. Native привязан к runtime b2c4 / tree **2af965d2337d1d11d98cdc58c018e1fb86f9f0a1**, без compatibility patch, `runtimeRestored=true`. Это подготовительные проверки, не live-приёмка.
- Marker **682616d291f60f36a4c22359fd6eb7c5df9eced0** разрешил выпуск проверенного controller0b4. Для runtime b2c4 собран image **d0f76701…**, scope **49 / pricing153**; его build receipt сохранён в artifact. Этот build receipt не устанавливает, какой image был целью неудавшегося cleanup.
- Cleanup начался в **06:35:34.5748843 / 23:35:34.5748843Z**. Terminal **06:35:51.602 / 23:35:51.602Z**: `status=failed`, `completed=false`, `published=false`, `leaseReleased=true`; ошибка — `china_code_app_image_cleanup_pending`. В `appImageCleanupBeforeReserve`: `completed=false`, `status=pending`, `uncertain=false`, `errorCode=proof_invalid`.
- Штатный controller выполняет этот обязательный cleanup раньше staging, reservation и активации. Эти этапы и live browser в №51 не достигнуты; live browser report отсутствует. Счётчики source requests, восстановлений generation, расчётов, записей и удалений в cycle report равны **0**. Выпуск №51 не является подтверждением rollback или ошибки supplier-запроса.
- Artifact и сохранённый excerpt шага21 содержат только общий `proof_invalid`. Внутренний код host proof, target runtime/image и witness не установлены. Saved supplier records имеют `attribution=saved_outer_request_metadata_only`; связь этих записей с остановкой cleanup не установлена. Browser reports из `_temp` относятся к offline fixtures.

[Отчёт №51 с hashes, terminal, CI95 и границами доказанного](../operations/2026-11-29-japan-release51-cleanup-proof.json).

## Подтверждённый результат №50

- [CI93](https://github.com/jeep-jim/AvtoCena/actions/runs/46196083685) точного controller **6ddda0c8252b2008caac326786e03be177b18843** прошёл: **1978/1978 controller, 828/828 native в 85 файлах**, 0 fail/skip, web/engine typecheck; все обязательные шаги 5–17 — success. Native привязан к runtime ba351 / tree **63fe8ffcf1288b2393ef7ebfcb7a45ff54c935af**, без compatibility patch. Это CI, а не живая приёмка.
- Marker **a4aa19b04055534ddbeda443be127f11f60a941b** изменил только разрешение выпуска controller6dd. Выпуск №50 прошёл подготовку кандидата, активацию и начал живой браузерный сценарий. `stateStorageFailure` в terminal report отсутствует; применение именно третьей попытки чтения этим отчётом не доказывается.
- Health кандидата в **05:43:34.532–05:43:37.290** подтвердил HTTP200, runtime ba351 и прежний calculation digest. Следующий `plain_first`, без мощности/кузова/топлива, вернул **HTTP503 за 7411 ms**, **05:43:37.290–05:43:44.701**. Получены JSON `ok:false` и публичный `reason=operation_failed`; полного тела ошибки и catalog/page receipts нет. Значения количества, stale и partial недоступны (`null`), а не равны нулю/false.
- Terminal **05:44:50.720 / 22:44:50.720Z**: `status=rolled_back`, `completed=false`, `published=false`; `recovered`, `retentionPreserved`, `leaseReleased` — true. Ошибка — `china_daily_release_japan_browser_failed`. Поздние проверки мощности, UI, count, A4, цены, кроссоверов и 24→48 не выполнялись; скриншотов нет.
- Saved capture связан с runtime/marker/nonce и этапом `plain_first`, но все сохранённые supplier records предшествуют этому запросу. LIST1/COUNT около 05:43:18 и MODELS `bot` около 05:43:30 не объявляются причиной HTTP503. Ограничение записи слота раз в 60 секунд также не позволяет вывести отсутствие source calls из отсутствия новой записи.
- Точный образ №50 **891f08f1…** удалён: `removed`, `imagesRemoved=1`, `exact_terminal_image`. Перед reserve отдельно подтверждён `already_absent` для image48 f85. Очистка image49 **ab5c…** этими фактами не подтверждается.

## Диагностика HTTP503 из №50

Offline компиляция первого обычного запроса в retained5b1, f85 и ba351 даёт одинаковый LIST: **3556 байт**, SHA256 **7f7b34136741cb10d915f31a7c897911d2cc043923aa38faa40a2af6c8bf7398**. Этот запрос не читает локальный calculation index при компиляции и не запускает отбор мощности/кузова. Сохранённые LIST/COUNT из №50 имеют другие hashes. Оснований переписывать SQL как установленную причину нет.

Контролируемый локальный пример воспроизводит `503 / operation_failed / без receipt` при обычных ошибках чтения controls, конфигурации или маршрутизации до supplier call. Такой же внешний ответ возможен после успешного source read при ошибке enrichment/rate. Это доказывает недостаточность текущей диагностики, но не выбирает причину production-ошибки.

Runtime **b2c4ef7cf48e76429e2f818f411420574778785c** подготовлен для наблюдения этой ошибки; его дерево совпадает с локальным проверенным586. Независимый review, frozen baselines и точный CI95 — PASS. В №51 runtime не дошёл до активации и live-приёмки, поэтому причина production HTTP503 из №50 ещё не установлена.

Ограниченная диагностика содержит только фиксированные этап и категорию из **того же HTTP-ответа**, без текста исключения, SQL, адресов, секретов и дополнительных запросов. Состояние хранится в локальном callback каждого вызова, не на общем Error. Повреждённая диагностика отбрасывается; observer не может заменить исходную ошибку. Ошибки формирования ответа после успешного reader относятся к projection. Успешные supplier receipts через enrichment-исключение этим кандидатом не восстанавливаются; отсутствие receipts не означает отсутствие supplier calls.

Параллельный controller **024a0b362f45009807bc98984efe7d8d71268d4e** / runtime **31cdeeb11b60940c41986184cad28a9bfbfe9013** не выбран: [CI94](https://github.com/jeep-jim/AvtoCena/actions/runs/46200275110) завершился failure на обязательном browser pagination шаге16. Его диагностические поля изменили точное тело409; прежняя проверка в `tests/browser/ajes-pagination.mjs:452` сохранена. Исторический48-profile, проекция и аудит этого кандидата сохранены отдельно. Нового принятого выпуска нет; причина production503 ещё не установлена.

## Следующий шаг

Опубликован controller **b3b545a7ee3ef235f4681da51ae50ebf634c3cde**, сохраняющий допустимый фиксированный внутренний код ошибки и этап штатного cleanup в terminal-отчёте. Она должна сделать следующую остановку проверяемой по конкретной причине. Сохраняются исходный отказ, обязательность cleanup, проверки proof, полномочий и защищённых images, а также все функциональные условия приёмки. Конкретная причина `proof_invalid` не объявляется исправленной заранее.

Локальный полный controller pack — **1996/1996, fail/skip0**, frozen baselines и независимый review — PASS; адресные проверки — **15/15**. [Точный CI96](https://github.com/jeep-jim/AvtoCena/actions/runs/46203384220) запущен; его результат и live-приёмка пока **pending**. Исторические отчёты №50 и №51 сохраняются; runtime b2c4 пока не принят.

Для текущего отказа подготовлена отдельная разовая проверка `inspect-japan-cleanup51`: она перечитывает accepted/intent/lease, требует отсутствие активного lease и точное terminal-состояние №50, затем вызывает только `prepared()` неизменённого pinned host-модуля. Docker DELETE, записи файлов/состояния, запуск процессов и supplier-запросы запрещены; собственные lock descriptors закрываются. После проверки повторно сверяются все три документа. Наружу выходят только фиксированные код, класс и место ошибки; это новое наблюдение, а не доказательство исторической причины №51. Следующий шаг — этот read-only запуск без новой сборки или активации приложения; серверный результат пока не получен. Общая адресная проверка этого запуска — **96/96 PASS**, fail/skip0; frozen baselines и независимый review — PASS.

## Сохранённые условия

Новый выпуск сохраняет актуальные принятые данные Китая через штатное чтение accepted-состояния; исторический generation не подставляется вместо свежего accepted. В отчёте №50 manifest **bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7** и calculation **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90** соответствуют проверенному прежнему срезу. Pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, формулы, энциклопедия и ручные значения не меняются.

Для Японии остаются обязательны K→U, аукционная цена внутри power-групп, исходные даты, полный справочник, отдельно обозначенный source upper bound, город и фильтры, 24→48 без дублей. Время остаётся наблюдением. A4 нужно описывать по фактическим числам отчёта: один passed-флаг не доказывает ровно 24→48.

[Доказательства №51](../operations/2026-11-29-japan-release51-cleanup-proof.json). [Подготовка runtime b2c4](../operations/2026-11-29-japan-invocation-pipeline-candidate.json). [Параллельный аудит №50](../operations/2026-11-29-japan-release50-catalog-failure.json). [Доказательства №50 и offline-разбор](../operations/2026-11-29-japan-release50-pipeline-failure.json). [№49](../operations/2026-11-29-japan-release49-state-read-recovery.json). [№48](../operations/2026-11-29-japan-release48-unified-selection.json). [Постоянные правила Японии](japan.md).
