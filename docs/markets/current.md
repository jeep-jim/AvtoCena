# Текущий шаг

Checkpoint: **30.11.2026, 02:01, Asia/Krasnoyarsk**. **Задача Японии ещё не закрыта.** [Выпуск63](https://github.com/jeep-jim/AvtoCena/actions/runs/46296112835) ожидает общую очередь за [China daily14](https://github.com/jeep-jim/AvtoCena/actions/runs/46291804670); последний совместный снимок 30.11 в 01:57:44: pending / in_progress. Marker **d9c5710fd211bcda2ac9d5f28b9e4bc673113f54**, approved source **b842a9116c80dc0530f42ae599a0c67eb67c9aca**. Нового release marker и повторного сбора Китая не было.

## Готовый кандидат Японии

Runtime **695385b1612ec5c0d37769b96e9874c4b324d3e8**, tree **00151825c92ec1c706b55c8989ec926bcf3b650c**. [Исходное доказательство](../operations/2026-11-30-japan-factory-body-recovery.json), [независимая проверка](../operations/2026-11-30-japan-r4-independent-checks.json). Кандидат сохраняет literal-source отбор, полный источник моделей, последовательность K→U, хвост машин вне локальных body cohorts и предел восьми чтений. Новые восемь точных type/body references сверены по 13 документам Audi, BMW, Mercedes-Benz и MLIT; таблицы типов проверены визуально. Это приватное свидетельство для отображения и фильтра кузова, без подмены raw bodyType, числовых характеристик, энциклопедии, ручных значений и расчётов.

[CI121](https://github.com/jeep-jim/AvtoCena/actions/runs/46295146884) на controller **ba1de05925cdc9d4ef0158cde8f8ae11db0643f6**: 2253 controller pass / 0 fail / 3 диагностических skip; **952/952 native**, 91 файл, без skip; типы web/engine и десять browser artifacts прошли. Проверены 62 runtime paths и 160 pricing-diff paths, protected paths и прежние функциональные gates сохранены. Между CI source и activation parent b842 изменён только marker обновления карточек; это не отдельный CI на b842.

[Проверка R4 на четырёх сохранённых входах](https://github.com/jeep-jim/AvtoCena/actions/runs/46296768477) прошла **10/10**: максимум **5879/6000 form-encoded bytes**, запас 121; WHERE каждой K/U фазы побайтово прежний, COUNT и явная ценовая сортировка не получили body priority. Источник runtime/tree аттестован, supplier/host/write calls — 0. Использована явно неизвестная source body schema: bodyPlanComplete=false и источник неизвестных кузовов не сужается. Это бюджет компиляции, не доказательство выполнения CASE поставщиком или живой выдачи SUV.

## Плановое обновление сохранённых карточек

[Контрольный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295058087) подтвердил одну свежую сохранённую карточку после одного siteGET. [Обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220) подтвердил **5/5** обновлений: 91 examined, 62 invalid, 4 expired, 1 fresh, 19 notDue; штатная пауза при 494/500 storage exchanges. Lease снят, checkpoint и продолжение сохранены; в текущей странице осталось 9 записей, есть следующие страницы. **Полного охвата нет**, возраст непрочитанного хвоста неизвестен.

Workflow активен, cron **17 * * * * UTC**; новый sweep не чаще раза в UTC-сутки, незавершённый продолжается ежечасно. Обновляются существующие допустимые details возраста ≥6 суток и <7 суток, максимум 20 siteGET в партии и 100 в сутки; собственный лимит не гарантирует остаток общей квоты поставщика. Истёкшие ≥7 суток отмечаются без подмены даты. LIST/COUNT/справочники этот робот не обходит. Первый event=schedule ещё не наблюдён на точном снимке 30.11 в 01:55:44; ручные proof/normal не выданы за cron.

Первый proof остановился до siteGET из-за wire ETag. Исправление **819fc2c34ecaada4f6e05fba0eb54762bf6571da** сохраняет CAS, запрещает wildcard, передаёт тот же bare ETag как действующие REG adapters; 33/33 offline и два живых прохода выше подтверждены. HTTP308 сам по себе успехом не считается — требуется новый observedAt того же ID в сохранённом объекте.

## Очередь публикации и Китай

[Правка очереди0d88](https://github.com/jeep-jim/AvtoCena/commit/0d88d39edea6e467e4fbc22f75a8ef83be8ada71) добавляет только queue:max в два активных scheduled workflows, app release и отключённый daily mirror. Group/cancel:false, cron, triggers, guards и lease/CAS не менялись, existing3/3 checks прошли. Новые scheduled entrants могут ожидать последовательно вместо default single-pending замены. Остальные 25 одноразовых definitions сохранены. Уже ожидающий63 имеет прежний workflow source; переход смешанной очереди не объявлен проверенным. Самотриггерные старые host inspectors не затронуты.

[China daily13](https://github.com/jeep-jim/AvtoCena/actions/runs/46238032535) принял gen_china_46238032535_1 до шестичасовой отмены во время очистки. [Исправление d62](https://github.com/jeep-jim/AvtoCena/commit/d62c3f13520e7fd83fca066af36a218db1a48c3e) после новой публикации только сохраняет очередь очистки; not_due catch-up ограничен 28 минутами с резервом. Завершение остатка очистки пока не доказано.

[Read-only наблюдение](https://github.com/jeep-jim/AvtoCena/actions/runs/46297693728) в 30.11 01:53:12.795: принятое поколение остаётся13, runtime5b1, pending reservation нет, действующий lease принадлежит14. Снимок неатомарный и не доказывает внутреннюю фазу host/source. Daily14 ещё не имеет terminal outcome. Его accepted image/pricing runtime сохраняются; при следующем изменении serving plan нельзя терять принятый runtime из reviewed plans.

## Что требуется для завершения

Выпуск63 должен пройти прежние live gates и получить accepted report с привязанным browser report. Затем независимо проверить health SHA и обычный путь: явный Новокузнецк → бензин → до160 → вторая страница → числовое поле мощности и совпадение цены детали; полный выбор моделей, общий счётчик отдельно от 24/48, SUV, обе source-price сортировки, Back/scroll, фото списка и галереи. Плановый refresh подтвердить отдельным event=schedule и сохранённым прогрессом.

Последний [выпуск62](https://github.com/jeep-jim/AvtoCena/actions/runs/46284942532) откатился на SUV≤160: 0 карточек после восьми свежих source pages, прочие обязательные функциональные сценарии прошли. Retained5b1 восстановлен, lease снят. Обычный браузер в 30.11 00:35:45.122 подтвердил 24/24 загруженных фото retained5b1, город Москва; это не приёмка695. Защищённый runner блокирует image redirects, поэтому его network flags не заменяют обычную проверку фото.

COUNT отражает source candidates, не точную положительную перепись после локальных фильтров; FINISH не равен глобальной цене доставки. AJ — только Япония main/stats, год≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные данные, формулы, CRM, IDs и соседние рынки сохраняются. [Контракт](contract.md), [Япония](japan.md), [Китай](china.md).
