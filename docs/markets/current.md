# Текущий шаг

**30.11.2026, Asia/Krasnoyarsk — выпуски75 и76 откатились; принятого нового runtime нет. Подготовлен70369 с узким восстановлением pricing reads. В76 зафиксирована другая ошибка: JavaScript на общем каталоге; её причина пока не установлена.** [Разбор76](../operations/2026-11-30-release76-overview-javascript.json), [разбор75](../operations/2026-11-30-release75-pricing-read-recovery.json), [разбор74](../operations/2026-11-30-release74-crossover-hydration.json).

## Действующий production

Принятый runtime остаётся **e7934c27983331cb51dca5aa1917341bbdca9732**, tree **baf2495e9cb848f35deb596afcdc119000583e78**, image **sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd** из [выпуска71](https://github.com/jeep-jim/AvtoCena/actions/runs/46356618289). Отчёты75 и76 подтверждают rollback, retentionPreserved=true и leaseReleased=true; непринятые images удалены exact cleanup. После76 обычный browser health также показалe793. China generation **gen_china_46238032535_1** и pricing runtime **64c6338e0db23c8999096bceefbf113c0136fe15** сохраняются.

## Что произошло в выпуске75

[Выпуск75](https://github.com/jeep-jim/AvtoCena/actions/runs/46399360423), marker/controller **72cba626c3acc9c8bf6e8247367dc2d13c880499**, approved source **b9e99df8ef793a3fa3bb3588a09689587b43b357**. Все предварительные native/browser проверки, сборка и передача image прошли. Candidate runtime **f732615c11b75220d6d40e1de36c9412d7382491** был активирован, затем откатился.

Живой отчёт: plain_first и plain_warm дали fresh24/HTTP200 за7422ms и401ms. power_api с powerTo160 получил HTTP503 за20488ms, диагностическая граница pricing/object_storage_read_timeout. Это длительность всего запроса, не доказанный timeout storage20s. До crossover/UI приёмка75 не дошла; снимков нет. Скорость не была veto. Артефакт15371372478,49744bytes, SHA256 **f8afaef214b43f59d40824517a9955b3a979dd837172ee1585fe8bb7ddb26d75** проверен; подробные hashes — в отчёте.

Конкретный object и фаза/число транспортных попыток не сохранены. По коду необработанный timeout на этом пути возможен в обязательных getters настроек рынков или editorial. Пять deadline в saved failure используют один общий5s budget: это не пять доказанных GET failures. Тот же f732 прошёл power_api в74; постоянная ошибка формулы и сбой провайдера не установлены.

## Подготавливаемое восстановление

От f732 подготовлены ровно4 дополнительных пути: leaf `ajes-critical-read.ts`, его использование в `ajes-client.ts` и `ajes-admitted-pricing.ts`, регрессия `ajes-pricing-read-recovery.test.ts`. Существующий строгий completed GET/HEAD timeout/deadline matcher переносится без изменения: не более одного нового вызова callback для обязательного read. Один успешный market snapshot остаётся общим для pricing/preview. Повторный отказ сохраняет ошибку/503. Нет повтора supplier/quota/всего batch, увеличения timeout, старого/default fallback, изменения формул или бизнес-настроек.

Runtime **70369b89422f8c32cb0e1c46b74248610be1dec2**, tree **a4d2beabb2c6a547ad851de2130873103330b8df**, сохранён в `fix/japan-pricing-read-recovery-20261130`. Native66/66 (19новых) и независимый source review PASS; GitHub tree совпал с tested staged tree. Полный exact checkout ещё проверит обязательный CI. Исходные21 UI paths остаются побайтно прежними; новый combined scope должен быть ровно25. JS/Python allowlist, отдельный immutable follow-up manifest, exact runtime/tree/diff, required native checks и CI trigger обновляются согласованно. Не ослаблять source freshness/count/order/epoch/cursor/lease/rollback и frozen baselines.

## Уже проверенное исправление74

В74 transport прошёл, но browser остановился на stability_crossover_power160_append. Screenshot показал страницу2 и24 карточки без append response. Прямой click/navigation trace не сохранён: ранний SSR-link click до hydration — вывод из кода и снимка. Controller b9e99df8 ожидает существующий interactive marker и сохраняет ограниченную диагностику без raw URL/errors.

[RequiredCI149](https://github.com/jeep-jim/AvtoCena/actions/runs/46397530301) и companion navigation/WebKit прошли. Локально90/90 targeted tests и frozen baselines PASS. В сохранённом Chromium fixture оба delayed-JS случая: SSR24, до hydration0append/0native page2, после одна подгрузка24→48,0duplicate IDs. Exact163 component hashes проверены. Это fixture proof; живая crossover приёмка новой версии ещё требуется.

## Что включает UI-кандидат

f732 tree **c385d3869f9cda647485ddd76eb4433ff565fcea** содержит возврат всех счётчиков к прежнему shared стилю400/центрирование; Japan совпадает с ним. RUB — основная цена плитки/списка, а source FINISH JPY сохраняется для прежней аукционной сортировки внутри power groups. Seller-only RUB подписана «Без доставки и платежей»; формулы/данные не меняются. [UI-отчёт](../operations/2026-11-30-japan-ui-photo-correction.json).

Фото: обработка ошибки до hydration, ограниченные повторы того же URL, ручное восстановление и сохранение декодированной миниатюры того же фото при отказе оригинала. Новых proxy/mirror/cache-buster/IP нет. Обычная browser проверка фото после принятого выпуска обязательна: release read fence блокирует image redirects, его пустые снимки не доказывают отказ фото посетителю.

Cookie-плашка восстановлена без разрешения аналитике: необходимые cookie/настройки, `/cookies`, «Хорошо», key avtocena_cookie_notice_v1 на180дней. На mobile сверху с отступом шапки, desktop снизу слева. RequiredCI149:8/8 вариантов width/theme/storage, screenshot1440/light и390/dark просмотрены; counter1280/light и390/dark также проверены. Удаление Метрики/Директа сохраняется. [Cookie-отчёт](../operations/2026-11-30-cookie-notice-restoration.json).

## Следующий обязательный шаг

[Выпуск76](https://github.com/jeep-jim/AvtoCena/actions/runs/46405346669), marker7b148c0f, завершён rolled_back30.11 в18:25:44 Asia/Krasnoyarsk. Power API200/fresh24, обе вторые страницы и44source brands прошли. На /cars HTTP200, ready Japan rail и city link проверены, desktop/mobile screenshots сохранены; затем zero-pageerror assert отказал: catalog_visibility/overview_javascript. Текст/stack и точное число ошибок не сохранялись. До crossover76 не дошёл; причинная связь с pricing timeout75 не доказана. После отката обычный /cars загрузился без наблюдавшихся application console errors, но этоe793, не candidate.

Добавлена ограниченная безопасная диагностика перед прежним строгим JavaScript assert: число всех ошибок, до8 категорий/React codes/хешей без raw message/stack. Новые7 + timing4 + report-size8 =19/19 PASS; независимый review и frozen baselines PASS. Точная25-path candidate/controller binding подготовлена (локально66runtime +356controller tests PASS); следующий gate — required CI. После success — отдельный marker-only commit для guarded выпуска70369. Не начинать перекрывающие активации. Дождаться принятия, проверить health/runtime, UI, cookie, RUB и реальные фото обычным браузером. Production не объявлять исправленным по offline CI.

## Новая задача владельца: только число

Уточнение30.11 во время75: везде один числовой счётчик после рынка и в автомобильной выдаче/фильтрах, без «Найдено», «Показано» и повтора второй строкой. Пример screenshot: «Япония •18» и ниже «Показано18.». Задача добавлена; в текущий runtime она ещё не внесена.

Места: JapanCatalogCount + ajesCountExplanation (вторая строка), CatalogLoadMore (footer), CatalogFilters, CatalogCountLabel, HomePageClient, DealerGreenCatalog и public results-impl. Энциклопедия марок вне этой UI-задачи. Сохранить достоверность числа, source/query/loaded proof attrs, ARIA status/busy, состояния неизвестного/устаревшего значения и действие «Показать ещё». Helpers japan-browser-acceptance/japan-price-sort-browser/japan-source-count-browser и fixture japan-exact-count ищут footer ^Показано: согласованно перевести их на данные/реальные карточки, не удаляя функциональные проверки.

## Отдельные операционные остатки

Source COUNT — верхняя оценка исходных кандидатов, не admitted census; полный обход AJ запрещён. До исправления один обычный Audi A4 offer показал main photo,6 миниатюр и4 recommendations; после истечения кэша другой запрос получил visitor_restricted. Это ограниченные наблюдения, не доказательство исправности всех фото или причины пользовательского VPN.

Cached-detail cron17 * * * * UTC: существующие details возрастом≥6 и<7 суток,20GET/партия и100/сутки; [обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220)5/5, examined91, leaseReleased=true; весь остаток/schedule не подтверждены. China daily15 отказал с china_refresh_control_refused, принятое поколение13 действует. Эти остатки не расширять в текущую UI/recovery задачу.

Плановый [cache compaction](https://github.com/jeep-jim/AvtoCena/actions/runs/46401111113) после75: GitHub success, фактически deferred/publication_unresolved,0compacted/0PUT/0supplier requests. Его bounded reads не доказывают исправность конкретного pricing read. Старые writers/диагностические расписания не включать.

AJ — только Japan main/stats, год≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние данные сохраняются. [Контракт](contract.md), [Япония](japan.md), [performance](../operations/performance-contract.md).
