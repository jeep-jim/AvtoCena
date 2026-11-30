# Текущий шаг

**30.11.2026, 13:51, Asia/Krasnoyarsk — исправления счётчиков, рублёвой цены и фото; подготовка четвёртого обязательного CI после исправления тестового bootstrap и точного state binding.** Счётчик Японии должен совпадать с прежним стилем других рынков. В выпуске 71 направление правки было ошибочным: жирность 700 и нижнее выравнивание применились ко всем. Возвращаем 400 и центрирование; нормализованный японский wrapper сохраняем. [Проверяемый отчёт текущей задачи](../operations/2026-11-30-japan-ui-photo-correction.json).

## Действующий production

Принят runtime **e7934c27983331cb51dca5aa1917341bbdca9732**, tree **baf2495e9cb848f35deb596afcdc119000583e78**, image **sha256:dc3bbd030f879fa5c0f15aa4f6c825af309f3c60636d2cad4030ec52e4b2b3fd**. [Выпуск 71](https://github.com/jeep-jim/AvtoCena/actions/runs/46356618289) завершён SUCCESS; accepted/completed/published, retentionPreserved и leaseReleased подтверждены. China generation **gen_china_46238032535_1** сохранён. Pricing runtime **64c6338e0db23c8999096bceefbf113c0136fe15** неизменен.

Удаление Яндекс Метрики/Директа выполнено и сохраняется. Технические cookies, согласие на заявку, клиентские данные, CRM-статусы и Telegram остаются. Исторический [отчёт удаления](../operations/2026-11-30-yandex-retirement.json) описывает фактический выпуск 71; его ошибочная стилистическая часть исправляется текущим поручением.

## Что проверено по Audi A4

Обычный браузер открыл Япония → Audi A4 → Уссурийск → объём до 1500 → «Дешевле на аукционе»:24 карточки, счётчик 68. Большие иены и уменьшенная рублёвая цена воспроизвелись и на desktop: это поведение выбранной сортировки, не отдельный мобильный сбой. Новая правка оставляет RUB основной ценой в плитке и списке, сохраняя исходный порядок FINISH JPY внутри групп мощности. Никакой глобальной сортировки по delivered RUB не заявляется.

На корректной карточке `ajes-stats-6JGKIte4rU4lhG` декодировались основное фото,6 видимых миниатюр и4 японские рекомендации. В каталоге декодировались18 запрошенных фото,6 ниже страницы браузер ещё не запросил. Это конкретное наблюдение до исправления, не доказательство исправности всех фотографий или маршрута пользователя.

После истечения 30-минутного кэша тот же браузер и URL в **12:52:12** получили `visitor_restricted` от свежей попытки supplier. Сайт оставил 24 сохранённые карточки; COUNT вернул 503, метка «Количество уточняется». После отказа повторов и подмены IP не выполняли. Причина прежнего пользовательского error-screen и связь с VPN не доказаны. Отказ источника не объявлять исправленным этой UI-правкой.

Цена **87 261 RUB** у первого дешёвого Audi — пересчёт аукционной суммы 169 000 JPY: в сохранённом ответе отсутствуют engineCc и deliveredPreview, totalRub=null, calculationStatus=needs_data. Добавлена видимая подпись «Без доставки и платежей» только для такой исходной цены; расчётные формулы и данные не меняются.

## Исправления и приёмка

Счётчики: фактический JapanCatalogCount сравнивается с прежним общим счётчиком по font-size, weight, цвету и центрированию. Фото: единый компонент обрабатывает ошибки до hydration, ручной повтор того же URL и сохранение уже декодированной миниатюры того же снимка при сбое original. Автоматические попытки остаются ограниченными; новых прокси, зеркал и cache-buster нет.

Компонентные проверки цены: 3/3 в isolated runtime и main. Перенесённые price/photo tests в main: 10/10; web typecheck runtime и main прошёл. Финальный controller suite: 2379 PASS, 0 FAIL, 31 прежний historical SKIP; baseline hashes сохранены. Локальный Chromium недоступен; официальный download дал 403. Визуальные сценарии выполняет существующий обязательный GitHub workflow на exact runtime перед контактом с host. Исходный кандидат **2347b2191aeef1e743ce612b4b50e185ad223f31**, tree **8098d558aadbd8c4523094e430766529f345e2a1**, опубликован в отдельной ветке; 15 UI/test путей. Photo native 22/22, web typecheck и сборка browser/SSR fixture прошли. Выпуск должен пройти прежние source/count/price/functional/state/lease/rollback gates и новые RUB/photo proofs. Первый required CI на controller 65e00a8 остановился до host: offline price-sort fixture не передал новый RUB mode и ожидал старый видимый JPY-block. DOM уже содержал 24 корректные карточки/source attributes. Controller fixture wiring исправлен: 58/58 адресных и 2375 полных проверок PASS. Затем в runtime изолирован слой ошибки фото и добавлена компактная кнопка для dense-карточки, чтобы сохранить название, рынок и избранное; общий reviewed scope остаётся 15 путей. Три вспомогательных workflow sidebar/navigation/WebKit прошли. Второй required CI подтвердил RUB, FINISH order и count, затем остановился до первого photo case: standalone fixture не определял process.env. VM воспроизвела ошибку; bootstrap исправлен без изменения продуктовых файлов22f. Дополнительно state-CAS тест выявил два пропуска нового exact predecessor в JS count/numeric guard; исправлены с обязательным RUB proof и отрицательными проверками, 80/80 PASS. SSR на exact runtime подтвердил вложенные primary images: старый layout collector их не находил. Collector адаптирован с сохранением проверки пустых областей, геометрии и видимых fallback-контролов; 83/83 DOM+state проверок PASS. CI3 прошёл bootstrap и 6 desktop photo cases, но остановился на ожидании скрытого SSR image после hydration. Причина пока не доказана: в тесте переносим pauseAt после actual failure UI, сохраняем все URL/count/no-replay проверки, добавляем identity SSR node и bounded diagnostics. Продуктовый код22f не меняется. CI4 должен пройти все12+8 photo cases и остальные обязательные gates. До подтверждённого accepted-результата production считается e793.

Для следующего выпуска e793 сохраняется как exact accepted serving plan; отдельный successor разрешает только проверенные UI/test blobs. Исторический privacy manifest из 88 файлов не меняется, новых CRM/protected-path исключений нет. SHA/tree/diff, совместимость с pricing 64c, requiredCI и marker с единственным проверенным родителем обязательны.

## Отдельные операционные остатки

Историческая функциональная приёмка Японии: [выпуск 67](../operations/2026-11-30-japan-release67-acceptance.json). Source COUNT «В базе аукционов» — верхняя оценка исходных кандидатов, не точный admitted census. Полный обход AJ не выполняется.

Cached-detail: cron `17 * * * *` UTC, только существующие details возрастом ≥6 и <7 суток,20 site GET на партию и 100 в сутки; без LIST/COUNT обхода и подмены observedAt. [Проверенный обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220) — 5/5, examined=91, leaseReleased=true; полный остаток и scheduled выполнение не подтверждены.

[China daily 15](https://github.com/jeep-jim/AvtoCena/actions/runs/46313096797) завершился 04:47:34 с `china_refresh_control_refused` на `refresh_complete_source`, sourcePrepared/published=false, leaseReleased=true. Причина control отказа не установлена. Принятое поколение 13 действует; queue:max/sharedgroup/cancel:false сохраняются. Эти операционные задачи не расширять в рамках UI-исправления.

AJ только Япония main/stats, год ≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние данные сохраняются. [Контракт](contract.md), [Япония](japan.md), [Китай](china.md).
