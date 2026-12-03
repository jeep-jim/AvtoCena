# Текущее состояние АвтоЦены

Дата проверки: **03.12.2026, Asia/Krasnoyarsk**. Выполняется [утверждённый план завершения Китая/Японии и перехода к Корее](2026-12-03-completion-and-korea-plan.md). Дополнительные поручения владельца: устранить временную ложную недоступность японских карточек и сохранять открытый фильтр после изменения параметров на мобильном и настольном экране.

## Установлено — выпуск96

- [Выпуск96](https://github.com/jeep-jim/AvtoCena/actions/runs/47036355498), attempt1, успешно завершён **03.12 в 12:10:55**. Установлен runtime `69b4e127f79fd0428259a26bf9f84c42ebe91ce3`, image `sha256:13e8e88602d0d72d5dcafb74c960c09435175f0bef03f010604c9a45fce82321`. Принят исправленный public DTO японского кузова. [Фактическая приёмка](../operations/2026-12-03-japan-public-dto-release96-accepted.json), [независимый frozen audit](../operations/2026-12-03-japan-public-dto-release96-audit.json).
- Все 44 native steps проверены: 37 успешных и 7 ожидаемых пропусков. Actual fixture ZIP содержит 11 отчётов / 82 сценария / 77 полностью декодированных PNG / 90 файлов. Проверки исходника, pricing, 17 policy values, поколения, MINI→N BOX→FIT, lease и разрешённой уборки пройдены. Freeze96 не менялся после результата.
- Поколение Китая `gen_china_46910850542_1` и его manifest сохранены; семь счётчиков source/data mutations равны 0. Lease освобождён, retention сохранён. Pending-поля отсутствуют в отчёте, а не явно равны false. Старый 1b7/image защищён как current_or_rollback.
- FIT содержит 33 кода кузова, включая GS6; это не подтверждает полноту списка автомобилей по фильтру. История отказа95 и его неизменный frozen audit сохранены. Прежняя первопричина scroll failure95 не установлена; добавленное ожидание начальной геометрии не ослабляло исходные assertions.

## Дополнительные исправления — подготовлены, ещё не установлены

- Точный [candidate526](https://github.com/jeep-jim/AvtoCena/commit/526932038401abbc502b7fb6312cc49cfcf87d62), sole parent69, содержит 6 application и 4 test paths. [Описание поведения и приёмки](2026-12-03-japan-detail-and-filter-implementation.md), [source proof](../operations/japan-detail-filter-20261203/candidate-source-preparation.json).
- В контролируемой проверке прежний AJ detail client сохранял HTTP200 с пустым массивом как успешный ответ на 30 минут. Исправление распознаёт временную недоступность; допустимые сохранённые данные сохраняют исходную дату и строгий возраст <7 дней. Отдельно исправлен разбор непрозрачного AJ ID с `--`. Дополнительных запросов, обходов ограничений и расширения возраста нет. Причина конкретного screenshot без URL/ID/времени не установлена.
- Provider в публичном layout сохраняет раскрытие фильтра при замене результатов; ручное закрытие и Back имеют приоритет над поздним ответом. Обычный/дилерский контексты разделены, уход из каталога сбрасывает состояние. Проверка не обещает непрерывную видимость при полной перезагрузке документа.
- [Отдельный native browser run](https://github.com/jeep-jim/AvtoCena/actions/runs/47038796881) принят: 4 сценария 390/1440px × public/dealer, 30 проверок, 0 pageErrors/external requests. Старый компонент воспроизвёл потерю состояния. Прежние dealer scenarios прошли неизменённые условия; 900px — target, проверяемая разница <3px. [Actual artifact audit](../operations/japan-detail-filter-20261203/filter-persistence-native-audit.json). Это React fixture, не настоящая Next/RSC-навигация.
- Новый controller прошёл 229/229 targeted tests; на точном526 выполнены 10/10 новых unit tests. [Независимый review](../operations/japan-detail-filter-20261203/independent-controller-review.json) закрывает все найденные замечания, сохраняет 17 policy values и точные daily-планы27558/1b7/69/526. [Подготовка](../operations/japan-detail-filter-20261203/controller-preparation-review.json). Следующий шаг: required full native CI, отдельный выпуск, actual audit и ограниченная проверка сайта.

## FIT/GS6 — неполнота остаётся открытой

- После96 одна обычная браузерная навигация Honda/FIT/GS6 показала выбранные make/model/chassis и одну сохранённую машину с сообщением «Показаны сохранённые автомобили. Полный список пока недоступен». Document HTTP200, наблюдаемый запрос countOnly=1 — HTTP503. Retry не нажимался. [Точное наблюдение](../operations/japan-detail-filter-20261203/fit-gs6-post-release96-ui.json). Причина у поставщика этим не установлена.
- [Read-only saved-failure run5](https://github.com/jeep-jim/AvtoCena/actions/runs/47041408297) прочёл только три прежних фиксированных объекта метаданных. LIST и COUNT записали HTTP500, более поздний models — providerCode bot. [Actual ZIP audit](../operations/japan-detail-filter-20261203/fit-gs6-post-release96-saved-failure.audit.json) подтверждает происхождение метаданных. Это общие изменяемые слоты; их SQL hashes не совпали с проверенными простым и family-вариантами FIT/GS6. Нельзя приписывать эти отказы FIT или screenshot. Старый [разбор FIT/GS6](../operations/japan-fit-gs6-20261203/assessment.md) также сохраняет неизвестную причину filtered LIST.

## Китай — каталог принят, обслуживание поколений ещё проверяется

- [Daily23](https://github.com/jeep-jim/AvtoCena/actions/runs/46910850542), schedule, принят **03.12 в 01:13:12.158**: 288235 допущенных записей = 183852 priced + 104383 sellerOnly, 33 города. SourceObservedAt 02.12 в 23:25:40.464, cursor13502909. Manifest `74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6`; leaseReleased=true; app builds/encyclopedia/other-market writes 0.
- В daily23 generation GC был enqueue-only с 3 pending tasks и 0 deletions. [Retention4](https://github.com/jeep-jim/AvtoCena/actions/runs/46938471615) остановился `deadline_job` до plans/storage/lease; исходный metadata payload не сохранён, конкретное условие неизвестно. Это не доказанный timeout и не отмена принятого каталога.
- Диагностическая правка установлена в controllerA5: безопасные конечные коды, прежние metadata-предикаты, один GET, deadline, lease/CAS и GC сохранены. [Разбор](../operations/2026-12-03-china-retention-diagnosis.json). Успешная фактическая уборка и пустая очередь ещё не подтверждены; release96 retentionPreserved не означает pending=0.
- Точный принятый план1b7 восстановлен; новый controller дополнительно сохраняет неизменный принятый план69. Следующий штатный scheduled not_due может продолжить GC без нового источника. Ручной daily/dispatch так не работает: ради уборки не запускать новый платный сбор. Исторический daily22 failure остаётся в отчётах.
- В обычной desktop-проверке China→diesel фильтр и выбранные значения сохранились, итог 1546 при общем 288235. Исчезновение не воспроизведено именно на этом same-path переходе; это не опровергает найденный remount-дефект. [Наблюдение до526](../operations/japan-detail-filter-20261203/desktop-china-before-successor.json).

## Японский кэш, расписания и ресурсы

- [Refresh8](https://github.com/jeep-jim/AvtoCena/actions/runs/46897421952): 93 просмотренных записи, 3 подтверждённых обновления, paused_budget, continuation сохранён. Это обслуживание уже сохранённых stats detail, не полный сбор AJ и не обновление всех LIST/COUNT/справочников.
- Штатный [refresh9](https://github.com/jeep-jim/AvtoCena/actions/runs/47041993784) запущен marker-only с продолжением существующего checkpoint. Native job завершён success 03.12 в 12:23:37; actual artifact и продвижение sweep проверяются отдельно. Полнота обхода до этой проверки не заявляется.
- [Снимок сервера](../operations/2026-12-03-resource-snapshot-result.json) в **12:14:02**: MemAvailable 9717260288B = 9,050GiB, свободно на корневом диске 38799400960B = 36,135GiB. Делитель GiB = 2^30. Serving container: restartCount 0, oomKilled=false; SwapTotal 0. Runtime/image соответствуют96; 0 mutations/provider requests. [Native run](https://github.com/jeep-jim/AvtoCena/actions/runs/47040991653).
- Это разовый snapshot без CPU, inode, истории, alerts и всех файловых систем. P0 не закрыт: требуются ресурсная история и минимум два последовательных плановых цикла по [плану миграции](migration-plan.md). Счётчик 8 unreferenced images не является разрешением их удалить.
- [Проверка расписаний](../operations/2026-12-03-market-schedule-observation.json) отделяет конфигурацию cron от фактических запусков. Новые естественные Japan/China runs после8/23 на момент наблюдения не найдены; enabled/disabled state не доказан. Не объявлять расписания сломанными по отсутствию записи.
- [Registry retention463](https://github.com/jeep-jim/AvtoCena/actions/runs/46897951501) — отдельный Yandex Registry workflow с IAM401 до inventory. Причина не установлена; это не REG generation GC, ключи по догадке не заменять.

## Корея и следующие действия

- [Stage0](korea-stage0-2026-12-03.md) и [K1 scope](korea-k1-implementation-scope-2026-12-03.md) подготовлены. Новая система не установлена; production объёмы/полнота/квоты не проверялись. Цель: Auto API/Encar с2014, отдельные source/state/lock/pointer и обновление раз в2 дня.
- Подтверждённые разрывы старого кода: intake2022+ вместо2014+, другой admission cutoff, общий lock/manifest. Сохранённый H7 history/UI можно переносить выборочно; AJ fallback не возвращать. Новую метку2014 нельзя ставить поверх неполного старого2022 snapshot.
- Сейчас: полный выпуск526 и его фактическая проверка; затем ограниченное расследование FIT по привязанным данным, фактическое обслуживание GC/кэша и ресурсные доказательства. Подготовка Кореи продолжается параллельно; производственное расширение пока не принято.
- Реальное Telegram-превью и разрешённая production-сессия сотрудника остаются непроверенными. Не отправлять сообщения без явного поручения с адресатом. Далее: Корея→ОАЭ→Европа→Грузия; Зелёный угол/Akebono отдельно.

## Сохраняемые границы

Сохранять принятые интерфейс, фильтры, цены, данные, энциклопедию, CRM, доступы, ID, source/year/cadence правила и настоящие даты. AJ только Япония, без DUMP/зеркала/массового обхода/подмены IP. Подготовка, CI, установка, публичная проверка и настоящее обновление — разные результаты. Не возвращать секундный барьер или новый сбор соседнего рынка как условие японского выпуска.
