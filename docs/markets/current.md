# Текущий шаг

**30.11.2026, 15:42, Asia/Krasnoyarsk — выпуск72 откатился; готовим объединённое исправление счётчиков, рублёвой цены, восстановления фото и cookie-плашки от действующего runtime e793.** Публикация новой версии пока не подтверждена. [Отчёт исправлений](../operations/2026-11-30-japan-ui-photo-correction.json), [восстановление cookie-плашки](../operations/2026-11-30-cookie-notice-restoration.json).

## Действующий production

[Выпуск71](https://github.com/jeep-jim/AvtoCena/actions/runs/46356618289) принят: runtime **e7934c27983331cb51dca5aa1917341bbdca9732**, tree **baf2495e9cb848f35deb596afcdc119000583e78**, image **sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd**. После отката72 обычный GET `/api/health` 30.11.2026 в15:17:34 дал HTTP200, ok=true и тот же releaseSha e793.

China generation **gen_china_46238032535_1** сохраняется. Pricing runtime **64c6338e0db23c8999096bceefbf113c0136fe15** неизменен. Удаление Метрики/Директа сохраняется; исторический [отчёт выпуска71](../operations/2026-11-30-yandex-retirement.json) не переписывается. В71 ошибочно изменили стиль всех счётчиков и удалили стартовую плашку целиком. Пользователь просил Японию привести к прежнему виду остальных рынков, а плашку оставить без Яндекса.

## Выпуск72 и точная причина остановки

[RequiredCI5](https://github.com/jeep-jim/AvtoCena/actions/runs/46374172018) на controller **1a444640e254e84389c9c841ceb2daadc7e4796f** и runtime **2f38102fd1c46e480684805ec879626c70e6eaa2** прошёл:1007 native,12 основных photo-сценариев и8 recovery-сценариев. Дополнительные navigation и WebKit/sharing workflows прошли. Снимки счётчиков на1280/light и390/dark просмотрены: общий стиль400 и центрирование, включая реальный JapanCatalogCount.

[Выпуск72](https://github.com/jeep-jim/AvtoCena/actions/runs/46375974673), marker **cdbee4a7c1af7c232434e7dcb95d9b67af5a75d2**, завершился `rolled_back`, completed=false, published=false. Сохранение e793 и освобождение lease подтверждены; не принятый candidate image удалён exact cleanup. Артефакт15358217248 проверен по размеру9600294 и SHA256 **616b4aaa559ab5f4bfa3047995edc7ec48709449259a63b9067568e0c9048e1f**; все17 hashes снимков совпали.

Точка остановки: `stability_source_price_desc`, `japan_browser_source_price_rub_price_display`, timeout=false. В сохранённом наблюдении24 карточки,24 source-price attributes,6 свежих page receipts, сортировка totalRubDesc. Это не отказ по freshness/visitor restriction.

Проверка рублёвой цены требовала weight>=700. Неизменённый production CSS задаёт600 для `.font-black/.font-extrabold` внутри `.ac-page-copy` при `[data-public-typography]`. Offline fixture загружал CSS, но не имел этого marker; native fixtures задавали900. Исправляется воспроизведение реального public wrapper и точная проверка установленного стиля600. Полные per-row computed значения до исключения в72 не сохранились; остальные predicates не объявляются доказанно пройденными по screenshot.

## Кандидат и границы изменений

Опубликован runtime **f732615c11b75220d6d40e1de36c9412d7382491**, tree **c385d3869f9cda647485ddd76eb4433ff565fcea**, ветка `fix/functional-cookie-notice-20261130`. Его source parent d950 и промежуточный2f381 не являются accepted. Объединённый manifest от действующего e793 включает21 путь: 15 Japan UI/test paths и6 cookie/layout/test paths. Из старых15 blobs12 неизменны;3 получили отдельно проверенный узкий follow-up — compact recovery в списке и две photo-фикстуры. Accepted serving plan и retained image остаются e793/dc3.

Счётчики возвращены к exact pre71 component/CSS:400 и центрирование. Japan использует тот же стиль. RUB остаётся основной ценой плитки и списка при аукционной сортировке; исходная FINISH JPY остаётся атрибутом статьи для проверки прежнего порядка внутри групп мощности. Для seller-only RUB есть подпись «Без доставки и платежей». Формулы и данные расчёта не меняются.

Фото: общий компонент обрабатывает ошибку до hydration, ограниченные автоматические повторы того же URL, ручной повтор и сохранение уже декодированного preview того же фото при отказе original. Слой ошибки не закрывает название, рынок и избранное. Новых зеркал, proxy, cache-buster или изменений IP нет.

Cookie-плашка: «Используем необходимые cookie и хранилище браузера для работы сайта и сохранения ваших настроек», ссылка `/cookies`, кнопка «Хорошо». Новый acknowledgement key `avtocena_cookie_notice_v1`,180 дней, storage-sync и memory fallback. Разрешения на аналитику, старые ключи и сетевые вызовы отсутствуют. На мобильном плашка сверху с измеряемым отступом для header/sticky; на desktop снизу слева. Временные CSS offsets принадлежат плашке; исходные файлы энциклопедии не меняются.

Финальные cookie/privacy/photo native14/14, web typecheck, client/SSR bundle/VM/CSS parse и peer review прошли. Cookie Chromium fixture использует настоящий Onest/CSS/public marker и включает8 сценариев:390/1440,light/dark,normal/blocked storage; resize744 проверяет legacy sidebar. Исполнение браузера на exact runtime ещё требуется в новом обязательном CI. Локальный Chromium отсутствует, официальный download403; альтернативные mirrors не используются.

## Что известно о пользовательском Audi A4

До исправления обычный браузер воспроизвёл Япония → Audi A4 → Уссурийск → объём до1500 → «Дешевле на аукционе»:24 карточки, счётчик68, большие иены и меньшая RUB цена. На корректном offer `ajes-stats-6JGKIte4rU4lhG` декодировались main photo,6 миниатюр и4 японские рекомендации; в каталоге18 запрошенных фото,6 lazy ещё не запрошены. Это одно наблюдение, не доказательство исправности всех фото и не диагноз VPN.

После истечения30-минутного кэша в12:52:12 тот же браузер/URL получил `visitor_restricted` от свежей supplier-попытки. Сайт сохранил24 stale карточки, COUNT503 и «Количество уточняется». Повторов или подмены IP после отказа не делали. Причина прежнего error-screen пользователя и связь с VPN не доказаны; отказ источника не объявлять исправленным UI-изменением.

У дешёвого Audi169000JPY→sellerPriceRub87261, totalRub=null, needs_data; в сохранённом ответе нет engineCc/deliveredPreview. Поэтому показывается исключение доставки/платежей, не выдуманный полный расчёт.

## Следующий обязательный шаг

Exact combined21 source binding и pricing compatibility f732 прошли; RUB native37/37 прошли. Общий controller/host/state suite:2418 tests,2387 PASS,31 прежних SKIP,0 FAIL; baselines PASS. Следующий шаг — новый requiredCI на f732 со всеми прежними gates и cookie8. Только после success — marker с единственным проверенным родителем и guarded publication. Исторические privacy88/Japan15 modules неизменны; новых protected/CRM exceptions нет. Freshness/count/source-order/pricing/cursor/lease/rollback gates сохраняются.

## Отдельные операционные остатки

Историческая приёмка Японии: [выпуск67](../operations/2026-11-30-japan-release67-acceptance.json). Source COUNT «В базе аукционов» — верхняя оценка исходных кандидатов, не admitted census; полный обход AJ не выполняется.

Cached-detail cron `17 * * * *` UTC: только существующие details возрастом≥6 и<7 суток,20siteGET/партия и100/сутки. [Обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220):5/5, examined91, leaseReleased=true. Полный остаток и scheduled выполнение не подтверждены.

[China daily15](https://github.com/jeep-jim/AvtoCena/actions/runs/46313096797) отказал с `china_refresh_control_refused` на refresh_complete_source; sourcePrepared/published=false, leaseReleased=true. Причина не установлена, принятое поколение13 действует. Не расширять эту UI-задачу на указанные остатки.

AJ только Japan main/stats, год≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние данные сохраняются. [Контракт](contract.md), [Япония](japan.md), [Китай](china.md).
