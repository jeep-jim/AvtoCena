# Текущее состояние АвтоЦены

## Независимый контроль 15 декабря, 16:05 (Asia/Krasnoyarsk)

[Native freshness 16:01:07](https://github.com/jeep-jim/AvtoCena/actions/runs/49503030236/artifacts/16859958496): оригинальный ZIP SHA-256 совпадает, kind native-market-freshness-v1, 87 GET, 0 мутаций. Все шесть intents committed, China lease held (expires 16:09:21 на момент отчёта, не сбрасывать), остальные released. Принятые поколения и sourceObservedAt неизменны: China 13.12 04:38:05 / due 13.12 21:00; AutoPapa 06.12 17:42:25 / due 08.12 17:42:25; MyAuto retained 0/null; Korea 14.12 10:07:32 / due 16.12 10:07:32; UAE 15.12 09:52:28 / due 17.12 09:52:28; Europe 14.12 15:23:24 / due 16.12 15:23:24; Green 12.12 16:01:03 / due 15.12 16:01:03. Korea/UAE/Europe/Green schedule_missing; Green теперь due=true.

[China catch-up](https://github.com/jeep-jim/AvtoCena/actions/runs/49479078507) in_progress. [Georgia scheduled cycle](https://github.com/jeep-jim/AvtoCena/actions/runs/49484356326/artifacts/16860245418) failed в 15:45:46: georgia_cycle_native_failed, saved AutoPapa replay 14503 от 14.12 06:13:59 подтверждён, prepared/published=false, leaseReleased=true; первопричина неизвестна. Новые штатные marker-only cycles [Green](https://github.com/jeep-jim/AvtoCena/actions/runs/49503245166) и [Georgia](https://github.com/jeep-jim/AvtoCena/actions/runs/49503296249) уже in_progress, не дублировать. После завершения проверить accepted source и retention.

Japan detail sweep остаётся незавершённым (94 pending на текущей странице, 95 cumulative readback); последний scheduled run 14:45–14:47 paused_budget с checkpoint verified. LIST/COUNT freshness not_observed. [Offline witness](https://github.com/jeep-jim/AvtoCena/actions/runs/49502610091/artifacts/16861375707) 388 checks passed для d6983c8 — не публикация, не подтверждение живого счётчика. Не переустанавливать №169. После реального завершения China проверить счётчик; дополнительный detail cycle не запускался при активном China catch-up с общей серверной операцией.

[Новый физический замер 16:00:02](https://github.com/jeep-jim/AvtoCena/actions/runs/49502889633/job/152397590441): 156025131008/248735383552 bytes (62,73%), free 92693475328 bytes (86,33 GiB). Releases allocated 78976098304 bytes, Europe 12097429504, Korea 11967676416; две retained generation directories в Europe/Korea/UAE. Снижение занятости относительно замера 13:52; всё ещё выше утренней точки. Ничего не удалено этим контролем; не считать docker reclaimable разрешением удалить защищённые образы. Object Storage отдельно — [14:01:53](https://github.com/jeep-jim/AvtoCena/actions/runs/49482660903/artifacts/16853445814) 418567875009/1000000000000 bytes (41,86%); новая инвентаризация 49502889633 in_progress. Независимый прямой health снова DNS failure; индекс не подтверждает публикацию. Дополнительный observer не требуется, код и данные не изменялись.

## Независимый контроль 15 декабря, 15:05 (Asia/Krasnoyarsk)

[Native freshness 14:48:15](https://github.com/jeep-jim/AvtoCena/actions/runs/49491168454/artifacts/16855427607): архив SHA-256 подтверждён, 87 GET, ноль мутаций. Принятые источники и сроки неизменны относительно таблицы 13:31 ниже. Все шесть intents committed. Китай source 13.12 04:38:05 / due 13.12 21:00, [catch-up](https://github.com/jeep-jim/AvtoCena/actions/runs/49479078507) in_progress, lease held на момент отчёта. Грузия AutoPapa source 06.12 17:42:25 / due 08.12 17:42:25; MyAuto retained 0/null. [Первый catch-up](https://github.com/jeep-jim/AvtoCena/actions/runs/49480617854/artifacts/16855965752) failed в 14:41:08: replay 14503 записей от 14.12 06:13:59 проверен, но prepared/published=false, leaseReleased=true, georgia_cycle_native_failed; первопричина неизвестна. [Штатный цикл](https://github.com/jeep-jim/AvtoCena/actions/runs/49484356326) уже in_progress, не дублировать. Корея, ОАЭ, Европа и Green not_due; Green due 15.12 16:01:03. Korea/UAE/Green schedule_missing.

[Receipt №169](https://github.com/jeep-jim/AvtoCena/actions/runs/49470037592/artifacts/16853626718) подтверждает accepted d473c3d, 14:12:34, leaseReleased=true, без изменения China sourceObservedAt. Сохранять принятое владельцем поведение Japan. После фактического China restart проверить COUNT отдельно. [Штатный Japan sweep](https://github.com/jeep-jim/AvtoCena/actions/runs/49490828262/artifacts/16855902141): 3 freshReadback, checkpoint verified, paused_budget, 94 pending на текущей странице, полный sweep/LIST/COUNT не подтверждён.

Штатная retention после release: [Европа](https://github.com/jeep-jim/AvtoCena/actions/runs/49486905363/artifacts/16854853832) 862 объекта / 1305808317 bytes; [ОАЭ](https://github.com/jeep-jim/AvtoCena/actions/runs/49487203710/artifacts/16854895307) 120 объектов / 118773964 bytes; обе complete, leaseReleased=true, accepted/intent unchanged. [Корея](https://github.com/jeep-jim/AvtoCena/actions/runs/49487207359/artifacts/16853328723) nothing_to_retire. Это Object Storage retention, не доказательство такого же освобождения физического диска. Receipt №169: штатно удалён один terminal image, физический free 87075618816 bytes после очистки (+1196744704 bytes). Это около 81,10 GiB свободно на момент receipt, не текущий замер; последнее полное распределение 13:50/13:52 ниже. Object Storage последняя инвентаризация 14:01:53. Защищённые поколения не трогать. Прямая независимая проверка сайта вновь ограничена DNS. Активные операции не дублировались, код не изменён.

## 15 декабря 2026 года, приёмка владельцем после выпуска №169

[Счётчик Японии при переключении фильтров принят](japan.md). Задача закрыта по подтверждению владельца. Приоритет перешёл к независимым обновлениям рынков. Исторические замечания ниже сохраняются для проверок после перезапуска.

[Отчёт на 14:21:54](https://github.com/jeep-jim/AvtoCena/actions/runs/49487207504) показывает просрочку Китая и Грузии. Идут [отдельное обновление Китая](https://github.com/jeep-jim/AvtoCena/actions/runs/49479078507) и [восстановление Грузии](https://github.com/jeep-jim/AvtoCena/actions/runs/49480617854). Проверки Кореи, ОАЭ и Европы вернули not_due. Пропуски расписания проверять отдельно от возраста данных. В следующих запусках сверять свежий отчёт и фактические даты источников.

## 15 декабря 2026, 14:20 по Красноярску

[Выпуск №169](https://github.com/jeep-jim/AvtoCena/actions/runs/49470037592) принят в 14:12:34, published=true, leaseReleased=true. [Сайт](https://avtocena.com/api/health) подтвердил d473c3d. Повторять этот выпуск не нужно. В браузере для Новокузнецка общий итог 626 290, AWD 103 652, AWD до 160 л.с. 86 623, все три фильтра 42 036. При [мощности до 160 и скрытии санкционных без AWD](https://avtocena.com/cars/japan?powerTo=160&hideSanctioned=1&city=Новокузнецк) есть карточки, но пустой итог и countOnly возвращает total=null, countIncomplete=true после перезагрузки. Мощность отдельно повторила общий итог, требует сверки. Приёмка семи сочетаний остаётся открытой. Следующие записи отражают более ранние замеры.

Контрольная точка: 15 декабря 2026, 14:04, Asia/Krasnoyarsk. Код, принятие данных и публичная проверка отмечаются отдельно.

## Текущее поручение

Закончить точный счётчик Японии, параллельно восстанавливать обновления рынков и постоянный контроль пропущенных запусков. Публикация и обычные обновления разрешены. Работа активна; прежняя пауза снята.

## Проверка 15 декабря в 14:04 по Красноярску

[Сайт](https://avtocena.com/api/health) вернул c8781a79. Установка d473 в [№169](https://github.com/jeep-jim/AvtoCena/actions/runs/49470037592) ещё не подтверждена. [Китай](https://github.com/jeep-jim/AvtoCena/actions/runs/49479078507) ждёт в общей очереди catalog-next-china. [Грузия](https://github.com/jeep-jim/AvtoCena/actions/runs/49480617854) выполняется отдельно. [Обход карточек AJ](https://github.com/jeep-jim/AvtoCena/actions/runs/49479557795) сохранил позицию после двух подтверждённых обновлений. Этот обход не проверяет счётчик.

[Замер диска](https://github.com/jeep-jim/AvtoCena/actions/runs/49482660903/job/152329734619) показал 64,85% занято, включая 73,55 ГиБ выпусков. [Инвентаризация](https://github.com/jeep-jim/AvtoCena/actions/runs/49482931016) нашла копии баз в нескольких выпусках. Нельзя суммировать логические размеры как освобождаемое место. Очистка автоматически не подтверждена. Даты источников ниже относятся к утру, для действий использовать свежий отчёт.

## Независимый контроль 15 декабря, 14:05 (Asia/Krasnoyarsk)

[Оригинальный native-market-freshness-v1, 13:31:50](https://github.com/jeep-jim/AvtoCena/actions/runs/49479900316/artifacts/16852065071): SHA-256 архива совпадает; 87 GET, ноль мутаций. На момент отчёта шесть рыночных leases released, Europe intent committed. China catch-up уже pending в общей очереди с выпуском, Georgia cycle in_progress и следующий scheduled pending; дубли не запускать. Японский [detail run](https://github.com/jeep-jim/AvtoCena/actions/runs/49479557795/artifacts/16851650597) подтвердил 2 readback, checkpoint сохранён, paused_budget; 87 pending в текущей странице, полный sweep и LIST/COUNT не подтверждены. Предыдущий [timeout](https://github.com/jeep-jim/AvtoCena/actions/runs/49479195323/artifacts/16851710003) на GET bucket-acl до lease; не повторять немедленно.

Физический диск: [13:50:56](https://github.com/jeep-jim/AvtoCena/actions/runs/49482660903/job/152329734619) 161314476032/248735383552 bytes (64,85%), затем [13:52:48 read-only census](https://github.com/jeep-jim/AvtoCena/actions/runs/49482931016/job/152330629946) 73929039872 bytes свободно (68,85 GiB; 70,28% занято). Рост с 06:21 — 30,60 GiB. В 13:50 категория releases 78975827968 bytes; census обнаружил полные пары баз в нескольких выпусках, но их логические размеры не доказывают освобождаемое место. Только штатная retention после проверки ссылок/lease/current/rollback, удаления не выполнялись. Object Storage отдельно [14:01:53](https://github.com/jeep-jim/AvtoCena/actions/runs/49482660903/artifacts/16853445814) 418567875009/1000000000000 bytes (41,8568%). Независимый прямой запрос health ограничен DNS; публичная привязка поколения не подтверждена.

## Япония

- Публикация финального d473 запущена: [release 49427801878](https://github.com/jeep-jim/AvtoCena/actions/runs/49427801878), marker-only `3dc92fee7a3dc9a3029ce0108f5c6a564221457c`, parent `419c390c411c4e5f30f263b159cd5cc2c753769a`. На момент запуска статус in_progress. [Source CI 49373824920](https://github.com/jeep-jim/AvtoCena/actions/runs/49373824920) success, exact d473, штатный native runtime 1641 проверка и обе workspace TypeScript проверки пройдены. Отдельный release сохраняет собственные preflight/acceptance guards. Не дублировать выпуск или объявлять принятие до receipt.

- Последний проверенный публичный runtime — `c8781a790678f8fe0483fb57acf5b34833fcc793`; успешная проверка health около 00:58. Новый кандидат ещё не принят.
- Финальный кандидат [d473c3d](https://github.com/jeep-jim/AvtoCena/commit/d473c3d1037ed4607bff533a5102596ba202f5ab), дерево `c24cf171d3ba5830ec75793c284a57593739d9f1`, единственный parent c878. Проверены все 25 путей и точное совпадение локального и опубликованного дерева.
- Сохраняются только проверенные производные итоги с исходными sourceObservedAt/sourceCompletedAt и строгим сроком свежести. Полные AJ rows, ID и driveGroups не сохраняются. Восстановление COUNT не запускает supplier work или таймер.
- После рестарта один обычный LIST на тот же полный запрос, исходную дату и подтверждённый процесс восстанавливает дальнейшее обновление уже открытой вкладки. Ответ не заменяет загруженные карточки. Это покрывает AWD, мощность, скрытие санкций и все их сочетания; поддерживаемая мощность не ограничена одним значением 160.
- Для последующего чтения готового итога используется derivedOnly: локальный exact либо отсутствие результата, без scalar fallback. Обычный COUNT сохраняет прежний fallback. Transport control исключён из canonical hash, одновременные запросы разных режимов разделены. Green, unfiltered и неподдерживаемые параметры не расширены; даты, реальные IP, отказы, квоты и owner controls сохранены.
- Новый opaque process hint в заголовке чистого COUNT закрывает доказанный сбой: LIST уже использован на 15-й минуте, затем рестарт на 17-й теряет ещё не сохранённый результат. Вкладка распознаёт новый процесс, допускает одну попытку для него и читает готовый итог раз в минуту. История ограничена шестью процессами; тот же процесс, отказ, timeout или некорректный hint повтор не разрешают. Дата подсчёта не обновляется от этого сигнала.
- Адресные проверки: 103/103 PASS, app TypeScript exit0; независимый C6 review без блокеров. [Официальный producer точного опубликованного d473](../operations/2026-12-15-japan-all7-recovery-native.json): 377/377 PASS, 0 skips/cancels, 37 файлов, 42 входа, 25 source paths, app TypeScript exit0, clean before/after. Проверены холодное восстановление, source-free miss/expiry, новый процесс после использованного LIST, принятие нового exact до 25-й минуты, сохранение после 30/31/34-й и 48 загруженных карточек. Это подготовка, не приёмка сайта.
- Предыдущий [b9dc51d](https://github.com/jeep-jim/AvtoCena/commit/b9dc51dc64dfb92e3230a2bf984d99f0b5b6301d) прошёл 338 проверок, но независимая проверка выявила отсутствие rearm для трёх сочетаний без AWD. Его report сохранён как исторический, не подменяет новый witness.
- Source CI [e598 /49358185061](https://github.com/jeep-jim/AvtoCena/actions/runs/49358185061) завершилась ошибкой в 01:57:06: 9126 PASS, один FAIL, 54 исторических skips. Единственный отказ — устаревший ожидаемый LIFECYCLE hash в одном из 7 China producer-version assertions; финальный controller обновляет только этот literal до фактической версии нового producer, сохраняя все assertions.
- [M9](https://github.com/jeep-jim/AvtoCena/actions/runs/49306504066) откатился, recovered/leaseReleased=true. [M10](https://github.com/jeep-jim/AvtoCena/actions/runs/49337637396) намеренно отменён до обращения к серверу. Их исходные данные и пределы диагностики сохранены в [ночном отчёте](../operations/2026-12-14-night-market-recovery.json). Исправления ожидания streamed HTML и завершения SSH-child остаются в main.
- Порядок выполнения проверок уточнён без удаления gates: source CI идёт параллельно release preflight. Перед release marker отдельно должны пройти полный штатный native suite и обе workspace TypeScript-проверки на точном final native; release сохраняет собственные controller/Python/native/browser/build/roundtrip проверки до первого host-вызова. Отдельный CI не объявляется завершённым заранее. После установки обязательны accepted receipt/runtime, все 7 комбинаций, та же вкладка после исходного 30-минутного срока, reload и восстановление после реального China restart.

## Последние подтверждённые источники

[Оригинальный native report](https://github.com/jeep-jim/AvtoCena/actions/runs/49479900316/artifacts/16852065071), проверка 15.12 в 13:31:50. Время ниже — Asia/Krasnoyarsk; более новый actual report имеет приоритет. Источник и срок не меняются от даты принятия.

| Рынок | Принятое поколение | Исходный источник | Следующий срок | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49021016155_1 | 13.12,04:38:05 | 13.12,21:00 | Просрочен; catch-up pending |
| Корея | gen_korea_49194771700_1 | 14.12,10:07:32 | 16.12,10:07:32 | Источник актуален; schedule_missing |
| ОАЭ | gen_uae_49446912070_1 | 15.12,09:52:28 | 17.12,09:52:28 | Источник актуален; schedule_missing |
| Европа | gen_europe_49233186542_1 | 14.12,15:23:24 | 16.12,15:23:24 | Источник актуален; intent committed; schedule_missing |
| Грузия /AutoPapa | gen_georgia_48038561152_1 | 06.12,17:42:25 | 08.12,17:42:25 | Просрочен; cycle active после отчёта |
| Грузия /MyAuto | 0, дата null | Не подтверждён | Не определён | Полнота не подтверждена |
| Зелёный угол | gen_green_48954984594_1 | 12.12,16:01:03 | 15.12,16:01:03 | Источник актуален; schedule_missing |

## Восстановление обновлений

Опубликованные исправления ещё требуют фактической приёмки данных:
- Китай: исправлены исторический reader и проверка producer dispatch; catch-up повторно проверяет due под lease.
- Европа/Корея/ОАЭ: после успешного выпуска кода follower продолжает обычный цикл, включая prepared intent, с прежними source bindings, lease и CAS. Исправленный UAE checkout прошёл отдельный CI.
- Грузия: V2 gallery учитывает 16 файлов, первичная ошибка SSH сохраняется. [Проверен сохранённый источник](https://github.com/jeep-jim/AvtoCena/actions/runs/49313165820): 14 503 AutoPapa, исходная дата 14.12 в 06:13:59. Ordinary cycle ещё должен полностью проверить raw/receipt и принять источник.
- MyAuto: опубликован bounded Page1→Page6 diagnostic, не более 2 GET без повтора или обхода доступа. Новый запуск ещё не выполнен. Последний фактический HTTP 401 сохранён 06.12 на странице 6; это исторический отказ, не текущая диагностика.
- [Реальный cron Кореи](https://github.com/jeep-jim/AvtoCena/actions/runs/49346949812) завершился 15.12 в 00:29:22: completed=true, published=false, not_due, leaseReleased=true. Исходная дата источника не изменилась.

## Постоянный контроль

- По поручению владельца 15.12 закреплена обязательная утренняя и ежечасная проверка рынков и ежедневная диагностика занятости диска в AGENTS.md. Действующая ежечасная задача обновлена: после освобождения конкретного занятого ресурса независимо от успеха выпуска Japan разрешено штатное восстановление due native cycles с lease/CAS, без дубликатов. [Утренний observer 49415799914](https://github.com/jeep-jim/AvtoCena/actions/runs/49415799914/artifacts/16819871732), 06:07:10: China overdue, Europe prepared pending, UAE overdue, Georgia overdue/MyAuto unknown; Korea/Green источники not_due, schedule_missing; Japan detail cache schedule_missing, LIST/COUNT freshness не измерена. На момент отчёта активных рыночных циклов нет.
- [Замер REG 49417025245](https://github.com/jeep-jim/AvtoCena/actions/runs/49417025245), 06:21:31: диск 132.20 GiB занято из 231.65 GiB, 99.44 GiB свободно (57.07%); отдельно Object Storage 389.70 GiB. Не путать физический диск и Object Storage. Удалять только доказанно непривязанные данные штатным retention с защитой current/rollback; при 80% и опасном росте диагностировать раньше исчерпания ресурса. Причина распределения физического диска по категориям ещё не установлена.

Native GET-only observer проверяет реальные accepted sources, сроки, prepared publication, lease и отсутствие самого планового запуска. Exit 1 с корректным отчётом означает найденную проблему данных.
Ежечасная задача «Контроль обновлений АвтоЦены» включена и выполнила 5 проверок; последняя завершилась 15.12 в 02:07:16. Пока разрешены чтение и один observer marker при отчёте старше 75 минут. Новая инструкция включает безопасный catch-up условно после фактической приёмки Японии и завершения конфликтующих выпусков.
Workflow включены, но история подтверждает пропуски cron. Причина недоставки событий GitHub не установлена. Успешный CI и дата отчёта не доказывают свежесть каталога.

## Дальнейший порядок

Принять финальный Japan runtime и проверить expiry/reload. Дождаться фактических post-code followers и восстановления prepared Европы. Выполнить необходимые China catch-up и AutoPapa cycle последовательно; точный порядок определить по действующим runs и возможности совместить браузерное наблюдение после China с отдельным следующим циклом. China container restart не должен пересекаться с установками других рынков. ОАЭ обновить по наступившему сроку; Корею и Зелёный угол без due не пересобирать.
Проверить холодное восстановление Japan exact после China и включить разрешённый последовательный catch-up в постоянном контроле. Не дублировать runs, не сбрасывать lease/intent/checkpoint, не включать legacy/paused источники.
Энциклопедия, ручные характеристики, цены, CRM, фото и идентичность объявлений сохраняются. Ошибка источника не означает снятие автомобилей. Прежние задачи энциклопедии/расчётов, ссылок mobile.de и ставок 2027 отдельно сохранены в [предыдущей контрольной точке](https://github.com/jeep-jim/AvtoCena/blob/a0100d108d005d0dd07d0f95e814e6827cfa0ab6/docs/markets/current.md); здесь они не объявлены выполненными.
