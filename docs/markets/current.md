# Текущий шаг

Checkpoint: **29.11.2026, 06:20, Asia/Krasnoyarsk**. [Выпуск Японии №50](https://github.com/jeep-jim/AvtoCena/actions/runs/46196707385) подтверждённо откатился. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [№38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). Причина первого HTTP503 пока не определена. CI024/31cde остановился до выпуска на точном формате409. Кандидатe4afe восстанавливает прежние400/409; его полный повторный CI и live-выпуск ещё не выполнены. Нового принятого выпуска нет.

## Подтверждённый результат №50

- Controller **6ddda0c8252b2008caac326786e03be177b18843**, marker **a4aa19b04055534ddbeda443be127f11f60a941b**, runtime **ba3517da5d0597548d130fb8c399dc735b5c2aae**, tree **63fe8ffcf1288b2393ef7ebfcb7a45ff54c935af**. [Точный CI46196083685](https://github.com/jeep-jim/AvtoCena/actions/runs/46196083685): **1978/1978 controller, 828/828 native в 85 файлах**, fail/skip — 0; обязательные browser fixtures прошли.
- Поправка чтения accepted/intent из №49 использована. №50 дошёл до активации и живого браузера; terminal не содержит storage failure. Это не устанавливает постоянное устранение причины сетевого TIME_LIMIT.
- Единственный запрос каталога — **plain_first**, **29.11, 05:43:37.290–05:43:44.701**, **HTTP503 / operation_failed**, **7411 ms**. Валидных page receipts нет. Обработка может терять их и после успешного source-read; отсутствие не доказывает, что AJ не вызывался. Мощность, сортировка, 24→48, счётчик, A4, кроссоверы и расчёт в этом запуске не проверены.
- Все пять сохранённых supplier records завершились до plain_first. Capture связывает чтение этих слотов с runtime/nonce №50, но не выполнение старых запросов с ошибочным ответом. MODELS bot, LIST/COUNT empty и старые timeout не объявляются причиной этого503.
- Terminal **29.11, 05:44:50.720**: **rolled_back**, completed/published — false; recovered, retentionPreserved, leaseReleased — true. Image50 **891f08f1…** удалён по точному witness. Очистка другого image49 **ab5c1dda…** этим не доказана.
- ZIP **46161 байт**, SHA256 **1310415fd416a470f3c614b848d2ff6a7d1e5ebee95c87da84aaa387e2f012ae**. Browser report **3307 байт**, SHA256 **c7a3508b5ffc45e6787fb9a1432193075883e50e3c1d92aa8a511686da329cc6**. После terminal health в **05:45:46.878328** подтвердил HTTP200/ok, **5b1** и прежнюю calculation version; это отдельное наблюдение доступности.

## Следующий шаг

- Доработка на основе ba351 сохраняет закрытые stage/code ошибки и настоящие валидные page receipts через исключения enrichment/pricing/recheck. Сохраняются исходные классы ошибок и статусы400/409/503; сырой текст, SQL, URL, IP и значения машин в диагностику не передаются.
- Runtime **e4afe87a8c6475370d7a6b12470cb68eabdab986**, tree **c3453c9c5d27e100fbebd46a99f1d521afe47a18**, точный scope48 / pricing152. Предыдущий CI46200275110 подтвердил **846 native /1983 controller**, но step16 не принял добавленные поля в409, step17 пропущен. Новая версия сохраняет точные400/409; диагностика только для503,24целевых теста PASS. Полные проверки нового SHA: **846/846 native в85файлах,1983/1983 controller**, fail/skip0; web typecheck и точный protected pricing proof PASS. Новый CI и live ожидаются.
- Локально собраны оба browser bundles и пройдена реальная SSR/card boundary (known/unknown, JSON). Бинарник Chromium отсутствует;12сценариев390/1440 локально не выполнялись. Браузерные assertions сохранены, требуется новый точный CI.
- Stage/code и receipts относятся к общему объекту ошибки. Shared rejected Promise может объединить параллельные запросы; limited:false не доказывает их изоляцию. Для привязки к HTTP-запросу нужны независимая request identity или однозначное сопоставление; совпадений времени/query hash недостаточно. Ошибочный HTTP-ответ всё равно не проходит приёмку.
- Повторы AJ, новое разрешение поставщика, подмена адреса, пустые editorial/owner defaults и ослабление функциональной приёмки не добавляются. Следующий ограниченный запрос должен сохранить основание для адресного исправления; причина №50 не выдумывается.

## Сохранённые условия

- Кандидат сохраняет локальный отбор мощности/кузова и ограниченный directory fallback, 24 карточки, до8 source reads, прежний бюджет широкого прохода, K→U, аукционную сортировку, реальные даты, город, справочник, source count, A4, crossover и расчёт. Отдельный diagnostic-профиль сохраняет все прежние gates и исторические scope41/44.
- Китай: generation **gen_china_46077223993_1**, manifest **bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7**, pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, calculation **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. Формулы, энциклопедия, ручные данные и права доступа сохраняются; полный обход AJ и зеркало запрещены.

[Доказательства №50](../operations/2026-11-29-japan-release50-catalog-failure.json). [Отдельный отказ №49](../operations/2026-11-29-japan-release49-state-read-recovery.json). [Правила Японии](japan.md).
