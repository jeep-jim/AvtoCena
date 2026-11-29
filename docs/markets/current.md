# Текущий шаг

Checkpoint: **29.11.2026, 12:58, Asia/Krasnoyarsk**. **Япония ещё не принята, задача не закрыта.** Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [release38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). **[CI108](https://github.com/jeep-jim/AvtoCena/actions/runs/46230710441) завершён success; [выпуск59](https://github.com/jeep-jim/AvtoCena/actions/runs/46231284031) выполняется.** Выбран runtime **84c9a06493c9a1103e6ce0aa1017f22b187e1af5**, tree **f57f18559c060b6b0427c11a5b388d817c5edb42**. Результат живой приёмки ещё не получен.

## Проверенный CI108 и активный выпуск59

CI108: exact controller **9b1cace07aa48404100f023f2e6d42b871567c4c**, tree **5b04ab348dc3da0ef1d7ef5d326f75316fdfac05**, attempt1, job **141245643380**, terminal **05:54:58Z**. Все обязательные шаги5–17 успешны без пропусков: **2132/2132 controller**, **903/903 native в87 файлах**, web+engine types и browser fixtures. Native привязан к exact84c9/tree f57, `compatibilityPatchApplied=false`, `runtimeRestored=true`. Root независимо прочёл terminal metadata и первичные controller/native/type/browser anchors. [Привязки, хеши и область проверки](../operations/2026-11-29-japan-ci108.json).

Release59: run **46231284031**, job **141247425078**, attempt1, created **05:56:37Z**. Marker **33c03f258cc3c8882a2bd1addb00e163a8cf42b6**, tree **d84c01364a616b811b113f157739c95ac04c073d**, direct parent approved9b. Изменён только `.github/market-runs/catalog-next-china-photo-release.json`. Перед CAS проверены свежий main и отсутствие активного ordinary code release. Новый marker/rerun не создавать: использовать этот run, actual reports и terminal log. Обычный pipeline сохраняет все прежние functional gates, protected China bytes и автоматический rollback; результат их живого выполнения ещё не известен.

## Фактический результат58

Run **46225956612**, job **141230955780**, attempt1, marker **4b94f01561921cd43e1dd505c9e68a08d48f44f4**, tree **f0272ff76a13fbc565d2c5a45c310f202e527fa3** — прямой child approved controller **834693f263927cc42f6579bfb88201bea5ce0056**, tree **e4a0ce575c4844b382121a4376f024a5e3effe2a**. Runtime **8772304a6a59f9bda499cfe96317521fb6b4f126**, tree **1174d73692d067a5ab2e552e2cc509120730e4b1**. [Первичные привязки, полный failure report и hashes](../operations/2026-11-29-japan-release58-power-http500.json).

- Шаги5–19 успешны;20 штатно пропущен;21 failure;22/23 сохранили evidence. Bucket preflight пройден по фактическим последующим стадиям. Число ACL attempts не записано; упражнение третьей попытки не доказано.
- `code_stage` **04:52:12Z**, `daily_candidate_checked` **04:59:48Z**, activation **04:59:55Z**, browser **05:00:00Z**. Health before —200, runtime877, защищённый calculationVersion прежний.
- Plain first/warm — **200/24**,1299ms/349ms, из **fresh storage**, `supplierAttempted=false`. Обе даты источника **04:50:08.813Z**, возраст около594s. Это не новый успешный запрос поставщика внутри этих двух ответов.
- **Power API —503**,6557ms. Квитанция того же ответа: `source_read/unexpected`, `stage=supplier`, `supplierAttempted=true`, supplier **HTTP500**, тело **0 байт**, `stop=complete`, `truncated=false`. Query hash **fd0dc80887bd80adc9423f188c2dc56b418a6c42b1c3f63c68ed39189959565b**. Причина supplier500 не установлена; CAST/introducer не устранили наблюдаемый отказ.
- Saved LIST1 содержит тот же hash, **2982 SQL bytes** и500/пустое тело, окно **05:00:04.361–04.944Z**. Это583ms сохранённого диагностического интервала: от момента до резервирования квоты до формирования diagnostic после HTTP inspection; receipt5872ms и API6557ms имеют другие границы. Saved requestId отсутствует. Другой saved `detail/bot` не устанавливает причину этого500.
- Browser report **7266B**, SHA256 **65738e3c749b566b1f84cd736cebf47d79b15d82b27a0cdae4687b55a80952ba**, совпал с observed log. Только freshness/read fence успешны; UI/count/directory/A4/FINISH/SUV/detail journeys не достигнуты. Их false flags не означают отдельных выполненных сбоев.
- Terminal cycle: **rolled_back**, `completed=false`, `published=false`, `recovered=true`, `retentionPreserved=true`, `leaseReleased=true`; finished **05:01:02.437Z**. Новый image **sha256:d23c03d68f6cd171927ac88a76c11fb250a6ac0a2ce34a967901732eb76ee3b1** удалён1, `uncertain=false`. Сохранность подтверждена связанным controller report/image proof; отдельный accepted-state dump не выполнялся. Независимая свежая браузерная перезагрузка `/api/health` после terminal в окне **05:03:26–05:04:31Z / 12:03:26–12:04:31 Красноярск** показала `ok:true`, release5b1 и прежнюю calculation version; HTTP status не раскрыт. [Дополнительный отчёт с наблюдением health](../operations/2026-11-29-japan-release58-independent-evidence.json).

Nonce **8fc731688990603a06da214a3cc90136**, manifest **bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7**, oracle **b4e29f7994d8835993f02092ad5e29c006795d98696430880df18fc4b09423bf**. ZIP **47153B**, SHA256 **71f0c4611a99662bb170b1e48edb7a60491b281e56dd3c0c368ebf5299407844**;16 members/206671 expanded, CRC/path/bytes PASS. Integrity audits24/24 и31/31 PASS — это не live acceptance. Root прочёл все три actual primary reports и actual publication log.

## Выбранный объединённый кандидат и следующая работа

Сохранён [runtime84c9](https://github.com/jeep-jim/AvtoCena/commit/84c9a06493c9a1103e6ce0aa1017f22b187e1af5) на ветке `fix/japan-regexp-free-directory-20261129`: parent877, ровно **6 файлов**, два production и четыре существующих теста. Это точное объединение замороженного local6056 (SQL compiler) и locald985 / remote7c411 (directory normalization). Remote tree полностью совпал с проверенным localf5dec5; все шесть blob SHA сверены с локальными байтами до создания ветки. Ветка `fix/japan-regexp-free-selection-20261129` с head ea4d4b0 содержит другой compiler; её PR/CI не являются проверкой84c9.

Внутренний SQL выбора power/body-кандидатов обходится без REGEXP. Полные ASCII model tokens сначала проверяются точно с исходными годами; `CASE` и объединение байтово одинаковых power/body условий сокращают запрос без удаления соответствий. Далее доступны явные более широкие режимы. Ручные ID сохраняют точный `IN`, исходный non-ASCII и недопустимый ASCII-остаток; owner и entity/NFKC кандидаты сохранены. Прежние6000 encoded characters, reserve LIST/COUNT и8 чтений остаются. Нормализованный descriptor не получает unrestricted fallback. Другие существующие REGEXP вне этого внутреннего compiler, включая drive/census, не менялись.

Resolver теперь использует ровно два прохода `ajesText` для поиска соответствий и owner, как действительный admission. Исходное SQL-написание сохраняется; относящаяся к модели неподдерживаемая форма возвращает прежний неполный статус, а не пропадает при `complete:true`. Исправление [7c411](https://github.com/jeep-jim/AvtoCena/commit/7c41194352875aca9a376315b8fead5182280735) уже включено в84c9.

Локальные результаты имеют разные области и **не суммируются**:

- [SQL freeze](../operations/2026-11-29-japan-regexp-free-source-freeze.json):132/132 адресных теста, web/engine typechecks exit0. Изначальное строгое ожидание исключения CROWN сохранено; structural RED4 доказывает новое требование отсутствия REGEXP, не причинуHTTP500.
- [Directory proof](../operations/2026-11-29-japan-directory-normalization-proof.json): RED6 ошибок/2 контроля, GREEN8/8;141+45=186 успешных случаев по шести файлам в двух наборах, со всеми сохранёнными сбоями подготовки.
- [Точное объединение и интеграционная проверка](../operations/2026-11-29-japan-combined-integration-proof.json):30/30 в общем completeness test, включая все8 directory regressions и22 прежних случая; независимое review PASS. Удаление добавленного65-строчного блока побайтно восстанавливает peer test с его SQL adapters.

В проверенных локальных каталогах не найдены точные production calculation index и editorial snapshot. Поэтому конкретный режим/размер реального production descriptor и плотность выдачи ещё неизвестны. Синтетические LIST/COUNT budget fixtures не заменяют это наблюдение. Совместимость и стоимость SQL на AJ, причина500 и live acceptance84c9 пока не установлены.

[Привязка к controller и проверка профиля](../operations/2026-11-29-japan-combined-controller-binding.json) сохранили точные53/154 пути, все прежние условия приёмки и87 файлов native selector. В plan и существующем scope test синхронно изменены только четыре идентификатора/хеша; ограничения не ослаблены. Штатный локальный verifier прошёл на f5 с тем же деревом, но это не проверка удалённого checkout84.

Следующий шаг — получить фактический результат уже запущенного release59, проверить все live gates и после принятия открыть исходную страницу обычным браузером. Удаление ручных исключений, урезание моделей, ранний переход K→U, снятие8-page/6000 ограничений или ослабление gates не допускаются. Дополнительных AJ/host/storage probes не запускать. Подготовленный [пакет диагностических вопросов по58](../operations/2026-11-29-japan-release58-diagnostic-questions.md) не отправлялся и не заменяет продолжающуюся проверку исправления.

## Предыдущий controller и CI

[CI107](https://github.com/jeep-jim/AvtoCena/actions/runs/46225457155), exact834, attempt1, job **141229388256**, success **04:40:55Z**: обязательные5–17 успешны, **2132/2132 controller**, **888/888 native в87 файлах**, fail/cancelled/skipped/todo0, web+engine types и browser fixtures PASS. Native exact877/tree1174, `compatibilityPatchApplied=false`, `runtimeRestored=true`. [Первичные привязки CI107](../operations/2026-11-29-japan-ci107.json). Это не live acceptance.

[Bucket ACL правка](../operations/2026-11-29-japan-bucket-acl-read-budget.json): только opt-in bucket ACL GET получает максимум3 attempts в прежнем45s бюджете; default1×30s, accepted/intent ACL и policy прежние, PUT/CAS/owner/private ACL/lease неизменны. [Release57](../operations/2026-11-29-japan-release57-bucket-acl-timeout.json) имел final `GET/bucket/acl/headers/attempts2/TIME_LIMIT`; причина первой попытки неизвестна. Release58 прошёл preflight, но это не доказательство использования третьей попытки.

Runtime877: [точный source audit](../operations/2026-11-29-japan-regexp-text-operands.json), parent69c. Три REGEXP имеют explicit CHAR CHARACTER SET utf8mb4 и `_utf8mb4` literal. Дополнительные48 form-encoded байт на пару учитываются до выбора compiler mode. Предел6000, PW/year/manual/body/owner, K→U, FINISH, cursor epoch и защищённые данные прежние. SQLite проверки не подтверждают AJ/MySQL compatibility; live58 завершился power500.

Профиль **53/pricing154** и все10 live gates прежние; source/model coverage required, exact admitted census не требуется. Защищённый pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, calculation **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. Runtime data.ts побайтно прежний; формулы, энциклопедия, source/manual данные не менялись.

## Существующее SQL evidence56

[Release56](../operations/2026-11-29-japan-release56-empty-http500.json) также получил power supplier500/пустое тело. Уже завершённая [точная реконструкция](../operations/2026-11-29-japan-release56-reconstruction.json) восстановила69c SQL hash **370583a38a159da91cca2bf1e2838e39e61a255483f960b60f144ec51e1f7265**,2850B, три untyped REGEXP. Engine/column types/server grammar/root cause не установлены. Original historical inputs/actual URL не аттестованы;4092B — только синтетический URL. Нового probe/reconstruction run не требуется.

## Условия завершения

1. Конкретная правка должна пройти замороженные source/protected-pricing проверки, полный controller/native/types/fixtures и точный CI. Затем один обычный release, без параллельных markers/reruns.
2. Требуются `accepted/published=true`, точный новый runtime, полный live Japan report и сохранение accepted данных/расчётов Китая. При отказе выводить только фактическую стадию и связанные evidence.
3. Подтвердить свежий независимый **source upper bound**, полный справочник, A4≤160 continuation с фактическими размерами1..24+1..24; FINISH JPY обоих направлений внутри power lanes и SUV+160/Новокузнецк **24→48** без дублей/перестановки первых24. Успешные flags не подменяют наблюдаемый K→U, если unknown=0.
4. После acceptance обычным браузером проверить исходную ссылку, «Кроссовер» без мощности24→48, обе FINISH сортировки без мощности через24/25, city→petrol→checkbox→page2→detail, числовую мощность и Back/scroll. Временные значения не сохранять как глобальные ручные правки.

## Постоянные границы

AJ — main/stats, год>=2008, реальные посетители и ограниченный кэш точного запроса: свежесть30мин, разрешённый stale<7дней с исходной датой. Dump/зеркала/массового обхода нет. Историческое654060 не подставляется; source upper bound отделён от показанных24/48 и admitted census. Известные подходящие мощности идут перед помеченными неизвестными. Исключаются trucks/buses/machinery/доказаннаяGVW>3500; minivans/light vans не исключаются только по VAN или N1.

Owner/access, quota/cooldown, bounded recovery, source dates, принятые данные Китая и daily controller сохраняются. Время — наблюдение, не veto; доступность, свежесть и требуемая каждым сценарием полнота остаются условиями приёмки. Требования: [Япония](japan.md), [общий контракт](contract.md), [условия поставщика](japan-aj-supplier-contract-2026-11-28.md).
