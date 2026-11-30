# Текущий шаг

**30.11.2026 — выполняется поручение убрать повтор числа и нижнюю строку. Код `eddcd55` сохранён и проверен локально; на сайте пока принят выпуск77. CI151/152 прошли controller/native проверки, но выявили две ошибки тестового окружения: устаревшие заглушки подгрузки и смешение бюджетного COUNT с независимым Japan rail COUNT. Оба теста исправлены; CI153 подтвердил все5 numeric browser fixtures, затем нашёл старое ожидание суффикса «авто» в sidebar test. Оно приведено к строгому numeric-only тексту; все7 UI-файлов неизменны. Обе группы numeric/privacy выполняют все свои5 сценариев с общим отказом при любой ошибке. Следующий шаг — повторный обязательный CI точного runtime, затем отдельный guarded выпуск и проверка того же Audi A4/2023 в обычном браузере.** [Текущая правка](../operations/2026-11-30-numeric-only-counters.json).

**30.11.2026, Asia/Krasnoyarsk — выпуск77 принят в19:20:04. Счётчики возвращены к прежнему общему стилю; RUB, восстановление фото и cookie-плашка опубликованы. Обычный браузер подтвердил фото и общий стиль, но точный пользовательский поиск Audi A4 остаётся частичным.** [Принятие77](../operations/2026-11-30-release77-accepted.json), [обычный браузер](../operations/2026-11-30-release77-ordinary-browser.json).

## Действующий production

[Выпуск77](https://github.com/jeep-jim/AvtoCena/actions/runs/46413261002), marker **cdf1497ec2eb4b40f7587c6dbcfb499964b39f56**, approved controller **0abe4b72a9181d5d2bf244c0d3f33917c73b3d8d**. Принятый runtime **70369b89422f8c32cb0e1c46b74248610be1dec2**, tree **a4d2beabb2c6a547ad851de2130873103330b8df**, image **sha256:fab9d166f88050113d33b6a52e617a75055eb9de41c2fea5cfb1117d83bb39bf**. Aggregate: accepted/completed/published, retentionPreserved и leaseReleased=true. Обычный post-terminal health30.11 в19:20:48 показал200/ok и этот runtime.

Сохранены China generation **gen_china_46238032535_1**, pricing runtime **64c6338e0db23c8999096bceefbf113c0136fe15**, calculationVersion **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. Проверенная версия возврата: **e7934c27983331cb51dca5aa1917341bbdca9732**, image **sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd**. Exact cleanup удалил старый cf0 image, текущий и retained сохранены.

## Что опубликовано

Счётчики: MarketResultCount/CSS возвращены к прежним400 и центрированию; Япония использует тот же общий стиль. Обычный браузер на /cars проверил все6 рынков:14px/400, alignItems=center, точка9×9px; Китай и Япония просмотрены на скриншотах.

RUB — основная цена плитки/списка; source FINISH JPY сохранён только для прежней аукционной сортировки внутри power groups. Seller-only RUB подписана «Без доставки и платежей». Формулы, курсы и ручные данные не менялись.

Фото: обработка ошибки до hydration, ограниченные повторы того же URL, ручное восстановление и сохранение декодированной миниатюры того же фото при отказе оригинала. Новых proxy/mirror/cache-buster/IP нет. На пользовательском Audi A4 основной снимок и4 японские рекомендации показали реальные автомобили; подтверждены декодированные320×240, не все полноразмерные оригиналы.

Cookie-плашка сохранена: необходимые cookie/хранилище настроек, /cookies, «Хорошо», key avtocena_cookie_notice_v1 на180дней. На mobile сверху с отступом шапки, desktop снизу слева. Удаление Метрики/Директа сохраняется; этот выпуск не удаляет независимые карты/SmartCaptcha/ссылку Алисы/инфраструктуру Яндекса.

К f732 добавлены ровно4 пути для ограниченного восстановления обязательных pricing reads. Не более одного дополнительного callback после завершённого GET/HEAD timeout/deadline; повторный отказ остаётся503. Нет supplier/quota/batch replay, увеличения timeout или изменения формул. Combined scope25 подтверждён exact source proof; исходные21 UI paths неизменны.

## Проверки

[RequiredCI150](https://github.com/jeep-jim/AvtoCena/actions/runs/46411528390) completed/success на0abe: controller2407pass/31existing skips, runtime1032/1032. Photo12+8, cookie8 и price2 прошли; delayed hydration в обоих случаях24→48 без ранней навигации/дубликатов. Price fixture использует React18; это не доказательство полного Next19 shell.

Release77: source/manifest/diff, image receipt/storage proof и aggregate/log совпали. Все обязательные browser gates и6 final proofs повторно проверены; / и /cars по0 pageerror, live SUV16024→48 одной обычной подгрузкой без дубликатов.28/28 screenshot hashes совпали. Read fence ограничивает image redirects, поэтому обычные фото отдельно проверены в браузере.

После принятия фактический acceptedRuntimeSha из aggregate передан реальному daily-plan selector: выбран70369/treea4d2 и прежний pricing64c; неизвестный runtime отклонён, retained serving plan остаётсяe793. Это read-only проверка выбора, не исполнение будущего cron.

## Дополнительная проверка обычным браузером

Отдельный поиск Audi A4 / Новокузнецк (без фильтра объёма и сортировки из запроса ниже), Chrome1363×936:24→48 по обычной кнопке «Показать ещё»,0дублей, старые IDs и порядок сохранены. Проверены6видимых фото плитки и3списка320×240, main photo и6миниатюр карточки; в галерее открыты и переключены2фото640×480 без decoded-preview fallback. Счётчик400/14px, разница центров точки и числа0px. Записанный клик «Хорошо» закрыл cookie notice, закрытие сохранилось после перехода и reload. Ручной mobile QA здесь не заявлен. [Дополнительные наблюдения, точные CI/артефакт proofs и границы](../operations/2026-11-30-release77-pricing-read-recovery.json).

Эта проверка относится к названному запросу и фото; она не отменяет сохранённое ниже ограничение Уссурийск/engineTo1500/sort=totalRub и не доказывает доступность всех фотографий или полноту источника. Serving plans оставлены согласованным переходомe793→70369; замена только base plan нарушила бы уникальность runtime и predecessor invariant.

## Оставшееся ограничение

Обычный запрос Audi A4 / Уссурийск / engineTo1500 / sort=totalRub дал24 сохранённые карточки, основные цены вRUB и21 декодированное фото (3 ещё loading). Полноэкранная ошибка не появилась, но остались «Количество уточняется» и «Показаны сохранённые автомобили. Полный список пока недоступен.». У карточки есть сообщение о неполной части похожих предложений. На общем /cars Япония показывает сохранённую подборку с явной датой. Не объявлять этот точный запрос, COUNT или обновление источника полностью исправленными; причина текущего частичного ответа и роль пользовательскогоVPN не установлены.

Дальнейшая работа по этому ограничению — только в разрешённых чтениях AJ и текущем кэше, без полного обхода, зеркала или сменыIP; сохранённые автомобили не удалять при отказе источника. Новая активация для уже принятых UI-исправлений не требуется. Успех77 не устанавливает причину прежней JavaScript-ошибки76. [Разбор76](../operations/2026-11-30-release76-overview-javascript.json), [разбор75](../operations/2026-11-30-release75-pricing-read-recovery.json).

## Текущая правка владельца: только число

Уточнение30.11 во время75: везде один числовой счётчик после рынка и в автомобильной выдаче/фильтрах, без «Найдено», «Показано» и повтора второй строкой. Пример screenshot: «Япония •18» и ниже «Показано18.». Исправлено в отдельном runtime **eddcd5564093a8982bf07e935167db91a887d5d1**, tree **547fc5391153013a69241664671c64a3f3f1d0f2**: нижняя строка Japan и видимые footer counts удалены, остальные автомобильные счётчики выводят число. На сайте это пока **не опубликовано**.

Места: JapanCatalogCount + ajesCountExplanation (вторая строка), CatalogLoadMore (footer), CatalogFilters, CatalogCountLabel, HomePageClient, DealerGreenCatalog и public results-impl. Энциклопедия марок вне этой UI-задачи. Сохранить достоверность числа, source/query/loaded proof attrs, ARIA status/busy, состояния неизвестного/устаревшего значения и действие «Показать ещё». Helpers japan-browser-acceptance/japan-price-sort-browser/japan-source-count-browser и fixture japan-exact-count переведены на data-catalog-loaded-count/data-catalog-total с сохранением проверки реальных карточек, total/query/cursor/order. Numeric mode дополнительно отвергает вторую строку в заголовке. Native25/25 PASS. Полный обязательный controller suite: 2426 PASS, 0 FAIL, 31 прежний skip; исходные защитные проверки сохранены. Оба bundle исправленного pagination fixture и pre-browser сборка остальных5 scripts прошли локально; Chromium отсутствует, поэтому завершённых локальных browser scenarios0. Для663 прошли exact Git source proof,65 целевых controller tests и CI153 numeric5. В eddcd55 добавлен только sidebar test (scope16, pricing273): проверяются полные числовые строки и отсутствие второй строки Japan; COUNT формы без бюджета остаётся0, rail COUNT/LIST проверяются отдельно по полному запросу. Для eddcd55 exact source proof32 blobs и65 целевых controller tests прошли. Реальная browser-проверка нового runtime ещё обязательна в CI.


## Отдельные операционные остатки

Source COUNT — верхняя оценка исходных кандидатов, не admitted census; полный обход AJ запрещён. Cached-detail cron17 * * * * UTC работает только с разрешённым кэшем; подтверждён прежний проход5/5, весь остаток/schedule не подтверждены. China daily15 ранее отказал с china_refresh_control_refused, принятое поколение13 действует. Эти остатки не расширять в текущую UI/recovery задачу. Cache compaction после75 был deferred/publication_unresolved с0writes; новый проход здесь не подтверждён.

AJ — только Japan main/stats, год≥2008, реальныйIP, без дампа/зеркала. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние данные сохраняются. [Контракт](contract.md), [Япония](japan.md), [performance](../operations/performance-contract.md).
