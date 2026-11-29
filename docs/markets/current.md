# Текущий шаг

Checkpoint: **29.11.2026, 13:30, Asia/Krasnoyarsk**. **Япония не принята, задача не закрыта.** [Выпуск59](https://github.com/jeep-jim/AvtoCena/actions/runs/46231284031) завершился ошибкой `power_api` и штатным откатом. Новый runtime **84c9a06493c9a1103e6ce0aa1017f22b187e1af5** не принят. После завершения выпуска свежая браузерная перезагрузка `/api/health` показала прежний **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, `ok:true` и прежнюю calculation version. Полный пользовательский сценарий ещё не подтверждён.

## Что проверено в точном коде

[CI108](https://github.com/jeep-jim/AvtoCena/actions/runs/46230710441), job **141245643380**, attempt1, controller **9b1cace07aa48404100f023f2e6d42b871567c4c**, tree **5b04ab348dc3da0ef1d7ef5d326f75316fdfac05**: обязательные шаги5–17 успешны; **2132/2132 controller**, **903/903 native в87 файлах**, web/engine types и10 browser fixtures. Нативная проверка привязана к runtime84/tree **f57f18559c060b6b0427c11a5b388d817c5edb42**, `compatibilityPatchApplied=false`, `runtimeRestored=true`. Это проверка исходников и fixtures, не живой приёмки AJ. [Первичный отчёт](../operations/2026-11-29-japan-ci108.json), [независимая сверка полного лога и артефактов](../operations/2026-11-29-japan-ci108-independent-evidence.json).

[Runtime84](https://github.com/jeep-jim/AvtoCena/commit/84c9a06493c9a1103e6ce0aa1017f22b187e1af5) объединяет ровно6 файлов поверх877: два production и четыре существующих теста. Внутренний SQL выбора power/body-кандидатов подготовлен без REGEXP; directory resolver согласован с двумя проходами `ajesText` в admission. Исходные написания, ручные ID и полный набор входных модельных когорт сохраняются. При недостатке бюджета используются предусмотренные более широкие условия, включая префиксы; когорты не отбрасываются. Сохранены owner-исключения, K→U, предел6000 encoded characters и ограничение reader до8 страничных чтений. Другие REGEXP вне этого compiler не менялись. Ветка `fix/japan-regexp-free-selection-20261129` с head ea4d4b0 содержит другой compiler; её PR/CI не являются проверкой84.

Подтверждения: [замороженный SQL source](../operations/2026-11-29-japan-regexp-free-source-freeze.json), [directory RED/GREEN](../operations/2026-11-29-japan-directory-normalization-proof.json), [30/30 интеграционных случаев](../operations/2026-11-29-japan-combined-integration-proof.json), [точная привязка controller/runtime](../operations/2026-11-29-japan-combined-controller-binding.json). Разные наборы тестов не суммируются. Код сохранён, но устранение живого отказа выпуск59 не подтвердил.

## Фактический результат выпуска59

Run **46231284031**, job **141247425078**, attempt1; marker **33c03f258cc3c8882a2bd1addb00e163a8cf42b6**, tree **d84c01364a616b811b113f157739c95ac04c073d**, direct parent approved9b1. Изменён только штатный release marker; повторный marker/rerun не создавался root после обнаружения уже запущенного59.

- Точный образ84 построен, проверен, установлен для приёмки. Health before в **13:13:59–13:14:00** вернул200, `ok:true`, exact84 и прежний calculation hash.
- Plain first/warm вернули200 и24 карточки за4012/309мс. Оба ответа использовали сохранённые данные с `sourceObservedAt=06:00:14.981Z`, `supplierAttempted=false`; возраст около829с укладывался в30мин. Эти ответы не доказывают новое успешное чтение AJ во время приёмки.
- Power API вернул503 за7964мс, **13:14:04.567–13:14:12.531**. Квитанция того же ответа: `source_read/unexpected`, `stage=supplier`, `supplierAttempted=true`, HTTP500, тело0байт, `stop=complete`, `truncated=false`.
- SQL SHA256 **5955b1e660133a30e613775f43949e6a0defd15ce9e2372ae84a6919c8e31213**, сохранённая длина **3258байт**. LIST1/latest — две записи одного hash/окна **06:14:09.774–06:14:09.952Z**, а не два доказанных отдельных обращения. Их178мс начинаются до reserve и заканчиваются после HTTP inspection; это не чистое время SQL. API requestId — внутренний идентификатор АвтоЦены, не подтверждённый AJ requestId.
- Сохранённые LIST2/LIST3 относятся к более раннему времени. COUNT **06:07:21Z** предшествует activation84 **06:13:55Z**. Они не доказывают поведение84 либо причину этого LIST500.
- Freshness/read-only fence пройдены. UI, source count, directory, Audi A4, FINISH, SUV и detail journeys не достигнуты; их false flags не являются результатами отдельных выполненных сценариев. Скриншотов живых сценариев0.
- **Причина HTTP500 не установлена.** Из пустого тела нельзя вывести SQL syntax, unsupported primitive, размерное ограничение, блокировку, тип/кодировку полей или внутреннюю ошибку поставщика. Все признаки классификатора тела false; это не исключает перечисленные причины.

[Точные результаты и первичные привязки59](../operations/2026-11-29-japan-release59-independent-evidence.json). [Результат58](../operations/2026-11-29-japan-release58-independent-evidence.json) и [завершённая реконструкция56](../operations/2026-11-29-japan-release56-reconstruction.json) не подменяют наблюдение59.

## Откат и сохранность

Terminal **13:15:02.854 Красноярск /06:15:02.854Z**: `status=rolled_back`, `completed=false`, `published=false`, `recovered=true`, `retentionPreserved=true`, `leaseReleased=true`. Поля aggregate совпадают с единственным terminal JSON в первичном логе. Образ84 **sha256:40e04ad91c9d56e3adfc58b68680f8d8562d3a1e49e7bfd88c18a6b5203a9af3** удалён:1, `uncertain=false`.

Независимая сверка exact33c кода подтверждает обязательные authenticated recovery, rollback receipt, state CAS/readback и lease CAS/readback. Сами приватные host/lease payload в публичные артефакты не экспортированы. Protected paths/pricing неизменны; generation manifest прежний **bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7**. Обязательный host-путь копирует и проверяет все7 generation descriptors; их отдельные приватные hashes не публикуются. Нулевые controller counters не означают отсутствия source-запроса из runtime. [Независимая проверка recovery/image/retention](../operations/2026-11-29-japan-release59-retention-image-audit.json).

Свежий браузерный reload после terminal в окне **13:16:25–13:17:32 Красноярск /06:16:25–06:17:32Z** показал `ok:true`, runtime5b1 и calculation **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. HTTP status в этом наблюдении не раскрыт; обращений к каталогу/AJ не было. Это отдельное подтверждение видимой версии, не самостоятельная сверка всех приватных файлов. [Наблюдение health](../operations/2026-11-29-japan-release59-postterminal-health.json).

## Препятствие и следующий шаг

В доступных evidence нет серверного объяснения пустого500 и подтверждённого SQL-контракта AJ для фактически отправленного запроса. В проверенных локальных каталогах не найдены точные production calculation index/editorial snapshot; из одного hash/длины нельзя восстановить SQL либо доказать режим compiler. Новая спекулятивная правка или повтор84 не имеет доказанного основания.

Сохранён [краткий запрос Михаилу по59](../operations/2026-11-29-japan-release59-diagnostic-questions.md) и добавлено [техническое приложение](../operations/2026-11-29-japan-release59-diagnostic-details.md): нужен серверный код/текст ошибки уже выполненного LIST или подтверждённое ограничение API, позволяющее выбрать проверяемую правку. Сообщение не отправлено. Факт ответа500 не перекладывает причину на поставщика: неверная совместимость нашего запроса также не исключена.

После конкретного исправления: точный source/protected-pricing профиль → полный CI → один штатный release → все обязательные live gates → обычный браузер. Не ослаблять ограничения source, владельца, lease/CAS, полноты и rollback ради принятия.

## Что ещё требуется для закрытия

1. Принятый новый runtime: `accepted/published=true`, полный live Japan report, health before/after и сохранность принятого Китая/расчётов.
2. Свежий независимый source upper bound; полный справочник и supplier-only models; Audi A4≤160 с доказанным продолжением. Исходный COUNT, показанные24/48 и точный локальный census имеют разный смысл.
3. Обычное заполнение24, продолжение48 без дублей и перестановки первых24; известная подходящая мощность раньше неизвестной с видимой подписью. Если unknown=0, не заявлять наблюдённый K→U.
4. FINISH JPY по возрастанию/убыванию через границу24/25 внутри power lanes; «Кроссовер»=suv отдельно от offroad; suv без мощности и исходная suv+160/Новокузнецк.
5. После acceptance: URL-город при сохранённой Москве → реальный выбор города/Бензин/checkbox160 → numbered page2 → detail с числовой мощностью и совпадающей ценой → временное редактирование/восстановление → Back/scroll. Отдельно проверить Back после load-more48; глобальные ручные значения не сохранять.

## Постоянные границы

AJ main/stats, год>=2008, реальный IP, запросы посетителей, свежесть точного запроса30мин и разрешённый stale строго<7дней с исходной датой. Нет разрешения на dump/зеркало/массовый обход, подмену IP или ослабление квоты. Семидневное хранение не доказывает установленный scheduler. Историческое654060 не подставляется. Ручные данные, энциклопедия, формулы, админка, CRM, IDs, China daily controller и его принятое поколение сохраняются. Время записывается как наблюдение, не как veto.

Действующие требования: [Япония](japan.md), [общий контракт](contract.md), [условия поставщика](japan-aj-supplier-contract-2026-11-28.md). Следующий рынок не начинать до принятия Японии.
