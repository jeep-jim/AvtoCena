# Текущий шаг

Checkpoint: **29.11.2026, 11:22, Asia/Krasnoyarsk**. **Япония ещё не принята, задача не закрыта**. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [release38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). Кандидат **8772304a6a59f9bda499cfe96317521fb6b4f126** прошёл локальные проверки и точный [CI105](https://github.com/jeep-jim/AvtoCena/actions/runs/46223404285). **[Штатный release57](https://github.com/jeep-jim/AvtoCena/actions/runs/46223988148) выполняется; terminal/live acceptance ещё не получены. Повторный или параллельный выпуск не нужен.**

## Выполняющийся выпуск57

Run **46223988148**, attempt1, начат **04:15:25Z / 11:15:25 Asia/Krasnoyarsk**. Marker **165248819f65d3cbcf7721a042667e996f2554ce**, tree **564220ed843bf6ec4fcfed5759163fb828cd87ca** — прямой child одобренного controller **c31a0e44c7be21523ce109d3e89d0d51f7db3628**, изменён только обычный release marker. Runtime877/tree1174, профили53/154 и все условия live-приёмки прежние. Отдельные supplier/host/storage probes не запускались.

Точный CI105: job **141222938164**, terminal **success** в **04:13:17Z**; все обязательные шаги5–17 успешны. Подтверждены **2098/2098 controller**, **888/888 native в87 файлах**, без fail/cancelled/skipped/todo; web+engine typecheck и12 pagination fixtures на390/1440 прошли. Native bound к877/tree1174, `compatibilityPatchApplied=false`, `runtimeRestored=true`. [Первичные привязки и контрольные суммы CI](../operations/2026-11-29-japan-ci105.json). Root прочёл terminal metadata и primary log; это не доказательство live acceptance.

## Последняя живая проверка

[Release56](https://github.com/jeep-jim/AvtoCena/actions/runs/46220252738), marker **00576ead2c7e4374ac1b4eb588152f5741a221e9**, controller **4a6ea21ada18b940da86bb656f00881434e8c75b**, проверял runtime **69c8c5769575c29099de7e38dbee3339fc829290**. [Основной отчёт](../operations/2026-11-29-japan-release56-power-http500.json), [независимая сверка первичных файлов](../operations/2026-11-29-japan-release56-empty-http500.json).

- Обычная выдача вернула HTTP200 и **24 свежие полные записи**, `hasMore=true`; receipt подтверждает supplier attempt. Тёплый повтор вернул те же24 и исходную дату без нового supplier attempt.
- `power_api` вернул HTTP503 за **21091 ms**. В том же ответе: `supplierAttempted=true`, `stage=supplier`, `reason=http_500`, пустое полное тело поставщика. Причина supplier500 не установлена. Отрицательные классификационные flags не устанавливают и не исключают её.
- Saved LIST/latest: SQL SHA256 **370583a38a159da91cca2bf1e2838e39e61a255483f960b60f144ec51e1f7265**, **2850 байт**, окно **03:41:51.682–03:41:51.833Z**. Эти151ms не равны полному21.091s API и не являются отдельно измеренным временем SQL. Более старые slots не назначаются причиной этого ответа.
- Остальные UI/count/directory/A4/FINISH/crossover/detail/append проверки не достигнуты. Terminal: `rolled_back`, `completed=false`, `published=false`, `recovered=true`, `retentionPreserved=true`, `leaseReleased=true`. Точный образ56 удалён с witness; принятые данные сохранены.
- [CI103](https://github.com/jeep-jim/AvtoCena/actions/runs/46219616303) для69c успешно выполнил2083 controller и884 native теста в87 файлах, обязательные шаги5–17 и typecheck. Это подготовительные проверки, не live acceptance.

## Новый проверенный кандидат

Runtime **8772304a6a59f9bda499cfe96317521fb6b4f126**, tree **1174d73692d067a5ab2e552e2cc509120730e4b1**, parent69c; дерево побайтно равно локальному25a5. [Замороженное изменение, обоснование, команды, hashes и границы проверки](../operations/2026-11-29-japan-regexp-text-operands.json).

Изменены только три места построения внутренних REGEXP: два `model_name` и один `id`. Поле явно преобразуется в CHAR CHARACTER SET utf8mb4, ASCII pattern получает introducer `_utf8mb4`. Снятие ровно этих трёх пар обёрток и двух строк комментария восстанавливает весь production-модуль69c побайтно. Фактические типы/charset/движок AJ неизвестны: это исправление документированного класса совместимости, а не доказанная причина500.

Явные типы учитываются до выбора compiler mode. Дополнительные48 form-encoded байт на пару могут выбрать существующий более широкий режим; рабочий предел6000 и явный отказ при непредставимости сохранены. Patterns внутри каждого режима, PW/year, ручные значения, owner-исключения, K→U, FINISH, курсоры/epoch и запросы/повторы сохранены. SQLite-адаптер проверяет семантику тестовых данных и бюджет, не выполнение MySQL/AJ.

**Локально:**125/125 affected tests; оба RED4/4 и последующие GREEN4/4 сохранены; web/engine typecheck exit0. Полный native pack: **888/888,87 файлов**, fail/cancelled/skipped/todo0, `compatibilityPatchApplied=false`, `runtimeRestored=true`. Полный controller на2eb65: **2098/2098**, все нулевые failure/skip counters; frozen baselines PASS. Штатный `verifyChinaPhotoCodeRuntime` PASS с exact877/tree1174 и неизменными protected pricing paths. Независимый source/freeze/canonical review PASS.

Контроллер сохраняет main **2eb65a8080bb53480bf6ba52b1df91faacf3504a** и все добавленные там диагностические файлы. Меняются только четыре runtime bindings и соответствующие четыре литерала current-successor fixture; закрытые профили53/pricing154 и обязательные acceptance gates прежние. [Отдельная inspection56](https://github.com/jeep-jim/AvtoCena/actions/runs/46222849795), созданная параллельной работой, завершилась `sql_binding_mismatch`: сохранённый слот уже содержит другой SQL hash/3580 байт вместо ожидаемых370583…/2850 байт; структура запроса56 не восстановлена, повтор не выполняется. Source pins, host scripts, доступ и критерии приёмки не меняются.

Сохранены предыдущие изменения: [точечный повтор завершившегося controls/password read timeout](../operations/2026-11-29-japan-critical-read-recovery.json) и [ограничение сложности subsequence regexp](../operations/2026-11-29-japan-bounded-subsequence-comparison.json). Фактическое использование повтора в56 не установлено. Альтернативный runtime0585/373 с изменённым `data.ts` не выбран; его локальные доказательства сохранены отдельно, защита protected pricing не ослаблена.

## Отдельная диагностика56

[Первичный отчёт inspection56](../operations/2026-11-29-japan-release56-saved-sql-mismatch.json): единственный GET фиксированного слота вернул **a440d986e4819cae1232ca714ba6147d5203c026cd020ab38c9f67f942ee84c9 / 3580 байт** вместо ожидаемых **370583… / 2850 байт**. Анализ остановлен до SQL structure; повтор и поиск истории не выполнялись.

**Read-only reconstruction56 подготовлена; marker и чтение ещё не запускались (PENDING).** Проверенные пять code files и отчёт inspection перенесены побайтово из cf913. Фиксированы runtime69c/tree5779 и только три owned GET: binding83ff, indexbf2c, текущий editorial. Полная redacted structure разрешается исключительно при hash370583 и размере2850; исторический snapshot и причина500 не аттестуются. CI105 относится к c31, а не к этому новому диагностическому controller; его workflow выполнит 37 offline checks до credentials. Все peer files, plan877, fixture и отчёты сохранены. Перед публикацией актуализировать status/main.

## Следующий шаг и условия закрытия

1. Дождаться terminal уже выполняющегося release57 и прочесть его связанные primary browser/cycle reports. Не перезапускать текущий marker и не создавать ещё один выпуск.
2. Подтвердить `accepted/published=true`, точный runtime877, актуальный accepted Китая, CAS и сохранение соседних данных. При отказе зафиксировать фактическую причину и результат автоматического возврата; зелёный CI не заменяет живую приёмку.
3. Подтвердить свежий независимый source count, полный справочник и Audi A4, FINISH JPY в обе стороны внутри K→U, SUV+160/Новокузнецк24→48 без дублей и перестановки первых24, сохранение фильтров/города и расчёта. A4 append брать из фактических чисел отчёта, не обещать24→48 заранее.
4. После acceptance обычным браузером проверить исходную ссылку, «Кроссовер» без мощности24→48, обе FINISH сортировки без мощности через24/25, city→petrol→checkbox→page2→detail, числовую мощность и Back/scroll. `suv` — «Кроссовер»; «Внедорожник» — отдельный `offroad`. Редактирование значения для проверки не сохраняет глобальные ручные правки.

## Постоянные границы

AJ только main/stats, год>=2008, реальные посетители и ограниченный кэш точного запроса: свежесть30мин, разрешённый stale<7дней с исходной датой. Dump/зеркала/массового обхода нет. Историческое654060 не подставляется. Source upper bound отделён от загруженных24/48 и локально допущенного количества. Неизвестная мощность остаётся после известных подходящих автомобилей с честной подписью. Trucks/buses/machinery/доказаннаяGVW>3500 исключаются; minivans/light vans сохраняются без blanketN1. Реальные IP, owner/access, quota/cooldown, bounded fallback и прежние условия supplier ошибок сохраняются.

Принятые данные Китая сохраняются через accepted/CAS вместе с daily controller, pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, формулами, энциклопедией и ручными значениями. Время — наблюдение, не veto; доступность, свежесть и полнота, требуемая каждым функциональным сценарием, остаются условиями приёмки. Требования: [Япония](japan.md), [общий контракт](contract.md), [условия поставщика](japan-aj-supplier-contract-2026-11-28.md).
