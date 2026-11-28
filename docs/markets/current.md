# Текущий шаг

Checkpoint: **29.11.2026, 05:18, Asia/Krasnoyarsk**. [Выпуск Японии №49](https://github.com/jeep-jim/AvtoCena/actions/runs/46194346499) завершился **failed до активации и живой приёмки**: контроллер не получил заголовки частного документа accepted из хранилища. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [№38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). Узкая поправка чтения состояния прошла локальные проверки; её точный CI и новый выпуск ещё ожидаются.

## Подтверждённый результат №49

- Точный [CI46193785419](https://github.com/jeep-jim/AvtoCena/actions/runs/46193785419) для controller **659950d3b54df961227076962a62a8a7149bf8e7** завершился success: **1967/1967 controller, 828/828 native в 85 файлах**, fail/skip — 0. Обязательные проверки точного runtime и браузерные fixtures прошли. Это локальные/CI проверки, не живая приёмка сайта.
- Кандидат — runtime **ba3517da5d0597548d130fb8c399dc735b5c2aae**, tree **63fe8ffcf1288b2393ef7ebfcb7a45ff54c935af**. Marker **7db3af3fff6ab3bd24e59395bad8b5aabb3b0bee** изменил только разрешение выпуска controller659. Runtime использует полный локальный отбор мощности/кузова; завершённый справочник f85 остаётся ограниченным fallback. Приёмка этой новой грамматики поставщиком не получена.
- Run **46194346499**, job **141132075282**: terminal **29.11 в 05:11:10.525** (`22:11:10.525Z`), `status=failed`, `completed=false`, `published=false`. Ошибка **china_state_storage_transport**: **foreground GET accepted/document**, фаза **headers**, **2 попытки**, причина **TIME_LIMIT**. В исходнике controller659 фоновые heartbeat читают lease; recorded accepted GET относится к основному пути проверки состояния.
- `retentionPreserved=true`, `leaseReleased=true`; поля `recovered` нет. Rollback не объявляется. Живая браузерная проверка Японии не началась, её отчёта нет; приложенные браузерные fixtures не заменяют эту проверку. Счётчики sourceRequests, generationWrites, priceCalculations и encyclopediaWrites — 0.
- ZIP artifact **15283382498**: **43157 байт**, SHA256 **dcaa40f92036f17d4f9fa19cdeb224c0a2861d21bbf313f539a9d5727221a6cf**. Локально сверены terminal, image/storage proof и отсутствие live browser report; exact scope и protected pricing paths подтверждены image receipt.
- Единственный cleanup witness относится к прежнему **image48 3060d83c… / runtime f85**: `already_absent`, `imagesRemoved=0`. Состояние очистки построенного **image49 ab5c1dda…** неизвестно. Четыре saved source-failure records не связаны с runtime/nonce/этапом49; bot и HTTP500 не приписываются этому запуску.
- После terminal, **29.11 в 05:12:13.230073**, сохранённое health-наблюдение вернуло HTTP200 / `ok=true` / **5b1** / прежнюю calculation version. Это наблюдение состояния сайта, а не доказательство публикации, rollback или функциональной приёмки.

## Следующий шаг

- Подготовлена только поправка контроллера: частные **GET accepted/intent document** используют тот же ограниченный режим, что lease — **до 3 попыток по 15 секунд в общем прежнем бюджете 45 секунд**. ACL остаётся на 2 попытках, PUT — на 1; проверки права операции, lease, ETag/CAS и остановка при изменённом или неизвестном состоянии сохраняются.
- Поправка затрагивает только `china-state.mjs` и его тест: **42/42 адресных, 1978/1978 полного controller pack, fail/skip — 0**, frozen baselines, diff check и независимый review — PASS. Проверены восстановление accepted/intent на третьем чтении после двух TIME_LIMIT в общем 45-секундном бюджете и остановка при изменённых ETag/содержимом до записи. Это локальная проверка controller-поправки; **точный CI и новый выпуск pending**. Следом — CI опубликованного controller, отдельный marker, штатное согласование состояния, stage и живая функциональная приёмка Японии. Перекрывающие выпуски не запускаются.
- TIME_LIMIT фиксирует отказ ограниченного чтения, но не устанавливает первопричину в сети или хранилище. Поправка не объявляется устранением причины предыдущего HTTP500. №48 остаётся отдельным подтверждённым rollback; его доказательства сохранены в отдельном отчёте.

## Сохранённые условия

- Runtime ba351 и scope **44/152 пути**, **8 чтений** и прежний 8-секундный бюджет широкого прохода, **24 карточки**, K→U, аукционная сортировка, исходные даты и свежесть, город, полный справочник, source count, A4, кроссоверы, 24→48, карточка и расчёт сохраняются. Время записывается как наблюдение; функциональные gates, lease/CAS и возврат не ослабляются.
- Китай сохраняет generation **gen_china_46077223993_1**, manifest **bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7**, pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, calculation **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. Формулы, энциклопедия, ручные значения и принятые данные сохраняются. Полный обход AJ, зеркало и подмена IP не добавляются.

[Доказательства №49](../operations/2026-11-29-japan-release49-state-read-recovery.json). [Отдельный результат №48](../operations/2026-11-29-japan-release48-unified-selection.json). [Постоянные правила Японии](japan.md).
