# Текущий шаг

Checkpoint: **29.11.2026, 09:14, Asia/Krasnoyarsk**. [Выпуск Японии №54](https://github.com/jeep-jim/AvtoCena/actions/runs/46212610008) дошёл до активации cda, затем завершился `rolled_back`: `published=false`, `recovered=true`, `retentionPreserved=true`, `leaseReleased=true`. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [выпуск №38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). Япония не принята, задача не закрыта.

## Подтверждённый результат №54

- [Точный CI100](https://github.com/jeep-jim/AvtoCena/actions/runs/46212007061) controller **b50a6dfabe0c73390ba7e9b09326c12ba7e6b8b4** прошёл: **2070/2070 controller, 847/847 native в 86 файлах**, fail/skip0; обязательные шаги 5–17 success. Runtime **cda60b0cd5967f3fc8ff5c90d0f28dd8e8dd8dec**, tree **2db18285b560ecc050eccbfd72f3f12fdda38b40**, scope 52 / pricing 153. Marker992db — отдельный обычный child b50, attempt1.
- Активация началась **09:02:13.594 / 02:02:13.594Z**. Health-before подтвердил cda и прежний calculation digest. Обычная выдача и тёплый повтор вернули по 24 машины, fresh/full/hasMore; оба были storage hits с исходным `observedAt=01:38:45.257Z`, `supplierAttempted=false`. Новое чтение поставщика ими не доказывается.
- `power_api` для Японии/Новокузнецка/page1/pageSize24/powerTo160 вернул **HTTP503 за 4567 ms**. Receipt того же ответа: request **53a404ac-9dd4-4c20-bdfc-e76cb185a3e3**, SQL SHA256 **8c02dacef9faa57f3b69fc2868a9093e73e75ecf226530bc5d7a00e2d5cd1961**, supplier HTTP 500, окно **02:02:22.461–02:02:26.605Z**. Тело: `inspectedBytes=0`, `stop=complete`, `truncated=false`; все текстовые flags false. Причина HTTP 500 не установлена. Отдельный saved MODELS/bot не имеет same-request binding и не подставляется как причина power HTTP 500.
- Поздние проверки UI, справочника, count, A4, сортировки, SUV 24→48 и расчёта не достигнуты; health-after отсутствует, screenshots пусты. Terminal **09:04:56.860 / 02:04:56.860Z** подтвердил rollback и освобождение lease. Точный image 54 **05f489477bd569e9e8bee6766c6d320a654197f12e76f9a08a955fcd1054929e** удалён, witness **d4a6e1924d45ea576e9dbe3e7bb707c28493a0c924511fc01d532d5a18030f42**. Удаление image 53 этим не устанавливается.

[Первичные отчёты, hashes и границы результата №54](../operations/2026-11-29-japan-release54-empty-http500.json). Узкий ACL recovery b50 сохранён; №54 прошёл дальше отказа №53, но необходимость именно третьей попытки не доказана. [Предыдущий отказ №53](../operations/2026-11-29-japan-release53-lease-acl-failure.json).

## Подготовленное исправление компилятора

Runtime **1cdeba76f4a603564650017331491778d27d7c0c**, tree **a4d939e7b8f44dd01a76e6034acbde1da8132287**, побайтно совпадает с проверенным локальным fe34. Изменены только `japan-source-selection-sql.ts` и его tests. В широких токенах промежуток не поглощает следующий искомый символ; ветки объединяются только при одинаковом продолжении. Exact-форма, ID/STEP/anomaly-ветки и окончательная локальная проверка сохраняются.

Основание — самостоятельный воспроизведённый риск сложности, а не установленная причина HTTP 500. Синтетический полный токен в ICU 76.1 истощал 32 единицы работы движка; новый вариант на тех же входах сохраняет последний обязательный символ и завершает правильное отрицательное сопоставление. Фактический запрос8c02 использует широкую ветку, но полный 873-байтный regexp/его mode и входы локально не сохранены. Движок/лимиты AJ и причина его HTTP 500 не установлены. [Исходное локальное сравнение до/после](../operations/2026-11-29-japan-bounded-subsequence-comparison.json).

Проверены **138/138** адресных тестов, **705888** независимых семантических сравнений; review PASS. Локальный controller 6fc прошёл **2070/2070**, fail/skip0 и frozen baselines; после привязки того же дерева к remote SHA 1cde адресный scope-test **6/6**. Точный CI окончательного controller ещё обязателен. Native/typecheck/live для нового runtime ещё не заявлены.

Бюджет остаётся 6000 минус общий encoded SQL reserve для LIST/COUNT/continuation; это не полный URL с авторизацией. Более длинная форма может раньше выбрать широкий prefix либо существующий bounded size fallback; равное число source calls не доказано. HTTP 500 не разрешает этот fallback. Проверки доступа, настоящий IP, quota/cooldown, предел чтений и отсутствие полного обхода сохраняются.

Bindings: scope **52 / pricing153**, runtime diff **79dac5dc0068bb5fd30853f532bbc44f0d62fbc2cb75583c3b445d79a81190a1**, pricing diff **7cff3adf01c7ed27d447c1bbc03c28d0466b8356075ffced8e4d876d066bef91**. Narrow lease ACL остаётся exact b50; более широкая локальная ACL-правка не включена.

## Что остаётся до закрытия

1. Точный CI опубликованного controller и его runtime, затем единственный обычный marker с проверенным непосредственным parent. При конкурентном обновлении main сначала сверить новый head; повторный выпуск не создавать.
2. Штатная публикация с сохранением актуального accepted Китая и автоматическим возвратом при отказе. Нужны terminal `accepted/published=true` и полный связанный live Japan report; зелёные fixtures этого не заменяют.
3. Подтвердить actual source count, полный справочник/Audi A4, FINISH JPY в обе стороны внутри групп K→U, SUV+160/Новокузнецк24→48 без дублей, city→petrol→checkbox→page2→detail и одинаковый расчёт. Числа A4 брать из фактического отчёта.
4. После live acceptance обычным браузером проверить SUV без мощности, обе сортировки без мощности, редактирование числовой мощности и возврат из детали с сохранённым списком/позицией.

## Сохранённые условия

AJ — только main/stats, год>=2008, реальные посетители и ограниченный кэш запросов; полного dump/зеркала/массового обхода нет. Историческое число 654 060 не подставляется. Общий source count отличается от загруженных 24 и точного результата локального отбора. Неизвестная мощность остаётся после известных подходящих автомобилей с честной подписью.

Новый код сохраняет текущие принятые данные Китая через штатный accepted/CAS, его daily controller, pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, формулы, энциклопедию и ручные значения. Последний наблюдавшийся calculation digest — **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. Время — наблюдение, не veto. Постоянные требования: [Япония](japan.md), [общий контракт](contract.md), [условия поставщика](japan-aj-supplier-contract-2026-11-28.md).

История: [№52](../operations/2026-11-29-japan-release52-power-failure.json), [№51](../operations/2026-11-29-japan-release51-cleanup-proof.json), [№50](../operations/2026-11-29-japan-release50-pipeline-failure.json), [кандидат cda и request-owned flags](../operations/2026-11-29-japan-http-failure-receipt-candidate.json). Уже завершённая readonly-реконструкция 46208921820 подтвердила 2441 байт SQL 8c02 с тремя owned-object GET, supplier/host/writes 0; исторический snapshot и серверный SQL mode не доказывала. Этот отдельный запуск не повторяется.
