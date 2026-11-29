# Текущий шаг

Checkpoint: **30.11.2026, 03:47, Asia/Krasnoyarsk**. **Япония ещё не принята.** R5 runtime **b525442a3b432c6702022745d9e415bcbc1dd555**, tree **14f392e2e80c9240854b7f498e04b273d5ae830e** опубликован в runtime branch и закреплён в main pin commit **129d201da152ffda19f708be08dc2215cb869a8c**. Текущий controller **8f8e66c2028d79e05e66a5bb518cfdf58620b0a1** добавляет только исправление диагностического replay. [Первый CI](https://github.com/jeep-jim/AvtoCena/actions/runs/46307154809) — success, native953/953 без skip, controller2278pass/11 dedicated-fixture skip/0fail. [Последний CI](https://github.com/jeep-jim/AvtoCena/actions/runs/46307818292) — success:953/953 native без skip, controller2278pass/13 historical-fixture skip/0fail, required browser/typechecks прошли. [Обычный выпуск R5](https://github.com/jeep-jim/AvtoCena/actions/runs/46308420397) запущен marker71a0fed, approved parentdd3db27; от CI8f8 до parent изменён только readonly marker. Live-приёмка ещё выполняется; accepted runtime пока **5b1e513dc9af3735e3b757c6fe7da763aa92837e**. [Доказательства и история](../operations/2026-11-30-japan-factory-body-recovery.json).

## Исправление и проверка Японии

R5 убирает активное CASE-приоритизирование кузова и возвращает обычный SQL-order auction_date desc, id asc. Сохраняются literal-source отбор, полный источник моделей и неизвестных кузовов, K→U, курсор, восемь чтений, обычный COUNT, явные сортировки и все live gates. Восемь точных factory type/body references R4 остаются; их исходное обоснование и [независимая проверка](../operations/2026-11-30-japan-r4-independent-checks.json) сохранены.

Исправлена отдельно воспроизведённая потеря private body evidence после display-only AUDI→Audi: make/model нормализуются теми же функциями, что существующий registry matcher. Связь с ID, годом, trim, chassis и текущей неизъятой registry reference сохраняется; реальные изменения личности автомобиля по-прежнему отвергаются. Raw body, числовые поля, pricing, энциклопедия и ручные данные не менялись. Настоящий admission→safety→displayIdentity→publicOffer путь проверен fixture; синтетический FX не является доказательством цены.

Локально прошли 83 adapter/page tests, 13 body-evidence tests и 6 main-pin tests без fail/skip. Реальные source verifiers подтвердили чистый exact runtime, **62 runtime paths / 160 pricing-diff paths**, оба binary diff SHA256, protected paths и одинаковый emitted JS для прежнего type-only исключения. Это не подменяет полный CI и живую приёмку.

[Выпуск64](https://github.com/jeep-jim/AvtoCena/actions/runs/46300102539) завершён rollback: published=false; recovered/retentionPreserved/leaseReleased=true. Единственный failed gate — SUV≤160: один запрос поставщика получил пустой HTTP500 за12,727с, строк не было; остальные22 Japan Passed flags=true. Один500 не доказывает запрет CASE или причину ошибки поставщика. Body-registry в этом запросе не дошёл до обработки строк. REG staging/readback занял13м43,892с, приём/проверка образа сервером8,571с, start→functional7м49,345с; это не timeout передачи образа.

[Replay64](https://github.com/jeep-jim/AvtoCena/actions/runs/46307835035) — success на точном695: исходная power page1 содержит24 уникальные записи observedAt19:51:43.663Z. Factory evidence даёт9SUV; после настоящих admission/safety/power/K/body остаются5 уникальных известных SUV≤160, из них4 pricingEligible. Дубли, authority mismatch, изменение мощности и потеря body на safety —0. Историческая plain schema недоступна и не подставлена; соответствующие assertions null. Шесть GET, source/host/writes0. Это pre-pricing первая K-страница, не доказательство видимых24→48, реального FX, display identity или public projection. Отдельная R5 fixture подтверждает сохранение body через настоящий display boundary.

## Плановое обновление сохранённых карточек

[Контрольный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295058087) подтвердил1/1 свежую карточку; [обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220) —5/5, examined91, checkpointVerified/continuationPersisted/leaseReleased=true. Осталось9 записей текущей страницы и следующие страницы; полного охвата нет, возраст непрочитанного хвоста неизвестен. ETag fix819fc2 сохраняет CAS и подтверждён обоими проходами.

Workflow активен, cron17 * * * * UTC; незавершённый sweep продолжается ежечасно, новый не чаще раза в UTC-сутки. Только существующие details возраста≥6 и<7 суток, до20 siteGET в партии и100 в сутки; expired≥7 суток без подмены observedAt. LIST/COUNT/справочники не обходятся. На общем снимке runs в30.11 03:34 первый event=schedule этого workflow ещё не наблюдён; ручные проходы не выданы за cron.

## Китай и очередь публикации

[China daily13](https://github.com/jeep-jim/AvtoCena/actions/runs/46238032535) принял gen_china_46238032535_1 до шестичасовой отмены во время очистки. [Исправление d62](https://github.com/jeep-jim/AvtoCena/commit/d62c3f13520e7fd83fca066af36a218db1a48c3e) после публикации сохраняет очередь очистки; not_due catch-up ограничен28 минутами с резервом. Завершение остатка очистки пока не доказано. Daily14 отменён guarded control с подтверждённым сохранением accepted/intent; его завершение cancelled02:06:04 и истечение lease перед64 подтверждены отдельно.

[Queue fix0d88](https://github.com/jeep-jim/AvtoCena/commit/0d88d39edea6e467e4fbc22f75a8ef83be8ada71) сохраняет group/cancel:false, добавляя queue:max; scheduled entrants не должны заменять друг друга как single pending. На снимке03:34 новых China daily после14 нет. Retained runtime5b1 и accepted China generation13 сохраняются; при следующей смене serving plan нельзя потерять принятый runtime из reviewed plans.

## Для завершения

Нужно завершение текущего обычного release со всеми live gates/accepted report и привязанным browser report. После acceptance — независимый health SHA и обычный браузер: явный Новокузнецк→бензин→до160→24→48→деталь, числовая мощность и согласованная цена; модели, общий source COUNT, SUV, обе source-price сортировки, Back/scroll, загруженные фото списка и галереи. Плановый refresh подтверждается отдельным event=schedule.

Защищённый runner блокирует image redirects, его network flags не заменяют обычные фото. Проверка24/24 фото retained5b1 в00:35/Москва не является приёмкой R5. COUNT отражает source candidates, FINISH — исходную цену, не глобальную цену доставки. AJ — только Япония main/stats, год≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные данные, формулы, CRM, IDs и соседние рынки сохраняются. [Контракт](contract.md), [Япония](japan.md), [Китай](china.md).
