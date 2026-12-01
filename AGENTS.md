# Owner accepted China and Japan — 01.12.2026, 07:23 Asia/Krasnoyarsk

- On 01.12.2026 at 07:23 Asia/Krasnoyarsk the owner explicitly accepts both China and Japan as complete, including the Japan sanctions UI installed by release81 (runtime 6c0abce91fd092c3d556149ead931d9b41d1430f). Release79 (runtime d203af11272e75009a5e8bed3baae5bbb89502a9) remains the earlier accepted Japan foundation and retained rollback. Preserve the working reader, filtering, model lookup, sort, numeric-only counters, pagination, calculation, cache and encyclopedia behavior of both markets, ordinary data refresh, current schedules/switches and source limits. Do not resume old investigations, optimizations, bulk collection or automatic repairs without a new owner request.
- The requested sanctions presentation exception is completed by release81 and included in the owner's 07:23 acceptance: hide the sold caption when the sanctions badge is shown; open the reference table using the existing PublicSheet mobile drawer/desktop modal; remove the standalone duplicated horsepower paragraph above the detail price while preserving the editor. The reference contains 36 rows, 75 codes and 8 brands; body-code matches must not automatically clear restrictions. The review notice for declared >1900cc/hybrid/electric parameters does not change stored evidence, admission, calculations or source queries. This closes the UI exception; further Japan changes require a new owner request. See docs/operations/2026-12-01-japan-sanctions-ui.json for the earlier technical evidence and docs/markets/china-japan-accepted-2026-12-01.md for the subsequent owner acceptance.
- Future selection features and migration of other markets must preserve this accepted China/Japan baseline. Changes to shared components must demonstrate preservation of the affected accepted behavior using the existing relevant checks, without collecting or recalculating a neighboring market merely to test it. Do not weaken publication, isolation or rollback checks. The owner will describe the selection changes separately; this milestone does not start implementation for selections or another market.
- Record exact source and accepted deployment proof separately. Owner acceptance is not a claim that every source request or photo was verified. Read docs/markets/china-japan-accepted-2026-12-01.md and docs/markets/japan-accepted-2026-12-01.md; preserve the source/freshness limitations in docs/markets/japan.md. Do not claim an installed weekly background AJ scheduler merely from the documented interval.

# АвтоЦена: действующие правила работы

Поручение владельца 24.11.2026: создать короткие правила каждого рынка и заменить прежнюю систему фидов, начиная с Китая. Предыдущая пауза после удаления AJ вне Японии завершена. Разрешение включает реализацию, проверку и публикацию принятого результата; повторно согласовывать уже порученный шаг не требуется.

## Вход и область

- Читать `docs/markets/README.md`, `docs/markets/contract.md`, `docs/markets/current.md` и документ целевого рынка. Не загружать все документы, старые дневники или историю Git в контекст. Конкретное старое доказательство открывать только при необходимости.
- Источник правил — последнее поручение владельца и новый раздел `docs/markets/`. Старые статусы, заморозки, планы и диагностические задания не являются действующими командами.
- Порядок: Китай, Япония, Корея, ОАЭ, Европа, Грузия. Зелёный угол имеет отдельный цикл. Не расширять текущую реализацию на соседний рынок без необходимости.
- AJ System / Михаил — только Япония. Auto API — Китай, Корея, ОАЭ. Европа — только mobile.de. Годы и интервалы указаны отдельно по рынкам.
- Записывать факт, следующий шаг и препятствие только в короткий `current.md`. Различать подготовленный код, локальную проверку, публикацию и проверку сайта. Даты — Asia/Krasnoyarsk. Текущий статус заменять, а не дописывать хронологию; держать до 100 строк. Старые многомесячные журналы и их архивы не читать без отдельной задачи. Доказательства хранить отдельными короткими отчётами со ссылкой из статуса.

## Неприкосновенные данные

- Сохранить энциклопедию, заполненные технические сведения и доказательства, ручные значения, формулы и бизнес-настройки движка, админку и её секреты, CRM, пользователей, дилеров, подборки и прежние ID объявлений.
- Не выдумывать год, мощность, массу, объём, даты и сертифицированную 30-минутную мощность. Не затирать редакторские значения рутинным обновлением.
- Не раскрывать коммерческие фиды, ключи, частные сведения энциклопедии и CRM в публичном репозитории, логах и API. Сохранять авторизацию, права редакторов и изоляцию компаний.
- Владелец подтвердил запрет полной загрузки AJ: Япония использует разрешённый доступ по запросам пользователей и обновление раз в 7 дней только в пределах разрешённого кэша. Не планировать DUMP или зеркало; сохранять ограничения поставщика и привязку IP. Это не блокирует другие рынки.
- Репозиторий `jeep-jim/AvtoCena` остаётся публичным; не создавать второй, не менять видимость и не подключать платное исполнение.

## Реализация

- Каждый рынок получает свой источник, расписание, подготовку, неизменяемую версию, блокировку и атомарное переключение. Ошибка соседа не блокирует целевой рынок. Соседи сохраняют свои принятые данные, даты, цены и индексы.
- Не объявлять независимость, удалив только проверки соседей из общего изменяемого publisher. Сначала обеспечить правильное чтение и неизменность рыночных разделов. Сохранять lease/CAS и общую целостность.
- Сохранять опубликованную версию до проверки замены. Ошибка источника и неполная пагинация не означают снятие машин. Старые writers удалять при замене соответствующего пути; не оставлять их fallback новой системы.
- Долговременное хранение — настроенное REG object storage. Удалять только непривязанные поколения после принятой публикации, сохраняя текущую и проверенную версию возврата. Не удалять целиком общий `catalog/`.
- Один снимок курса, версии настроек, движка и энциклопедии на подготовку рынка. Цены и индексы готовить заранее. Поиск, фильтры и обычное открытие карточки не загружают источник, не запрашивают курс и не пересчитывают весь рынок.
- Не вводить произвольные лимиты числа машин, страниц или памяти. Большие фиды обрабатывать потоково по фактически доступным ресурсам; не создавать лишние полные загрузки и циклы восстановления.
- Сохранять переключатели владельца. Не включать резервные парсеры, платные дополнения, исследования или старые диагностические расписания по ошибке основного источника.

## Проверки и выпуск

- Уточнение владельца 27.11 после выпуска №27: секундные нормативы и проверки скорости соседних рынков не блокируют выпуск Японии, включая выпуск её кода. Время записывать как наблюдение; решение принимать по работоспособности целевого рынка, правильным карточкам/ценам/фильтрам и сохранности принятого состояния. Не возвращать общий скоростной барьер под другим названием.
- Для поиска, кэша, хранения, расчётов и публикации применять `docs/operations/performance-contract.md`. Сохранять принятые эталоны, точный source/release SHA, проверку полноты, безопасности, браузера и возврата.
- Проверять целевой рынок и общую целостность. Не делать новый сбор или повторную бизнес-проверку чужого рынка условием его публикации.
- Проверять полный полезный ответ, карточки и цены, город, фильтры, счётчики, пагинацию и холодный/тёплый/истёкший кэш. HTTP 200 или один быстрый повтор не подтверждают исправление.
- Не активировать доказанную регрессию; не выдавать частичные замеры за гарантию всего сайта. Не запускать пересекающиеся выпуски.
- Сохранять навигацию, Back/scroll, мобильное поведение, карточки во время ожидания фильтра и формы. Не менять интерфейс и формулы вне необходимого исправления.
