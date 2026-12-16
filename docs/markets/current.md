# Текущее состояние АвтоЦены

Контроль 17.12.2026, 03:06 Asia/Krasnoyarsk. Время источников и сроков ниже — Asia/Krasnoyarsk. История и прежние поручения: [предыдущий полный current.md](https://github.com/jeep-jim/AvtoCena/blob/dc7f603ef1535d77977fa069e7e6635d767f6b81/docs/markets/current.md). Правила AGENTS.md: независимые native cycles, сохранение принятых данных, lease/CAS, no legacy.

## Принятые источники

[Оригинальный native freshness 17.12 03:06:19](https://github.com/jeep-jim/AvtoCena/actions/runs/49892512587/artifacts/17044036927): ZIP SHA-256 09c90c11651e4b1ea052fbfed5045392e49829d6ec6ab0048de71fb150cc2688 совпадает, kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций, 6 intents committed. Запуск workflow_run после отказа Georgia, не новый cron; последний cron 00:13:38, два интервала пропущены. Новый observer не дублировался. Отдельная история по filename недоступна, общая история и пять active statuses проверены.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49021016155_1 | 13.12 04:38:05 | 13.12 21:00 | overdue, cycle active |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | not_due / schedule_missing |
| ОАЭ | gen_uae_49446912070_1 | 15.12 09:52:28 | 17.12 09:52:28 | not_due / schedule_missing |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | not_due / schedule_missing |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue, cycle failed |
| MyAuto | retained 0/null | неизвестно | неизвестно | coverage incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | not_due / schedule_missing |

China [49856276867](https://github.com/jeep-jim/AvtoCena/actions/runs/49856276867) in_progress, lease до 03:20:17, принятое поколение прежнее. Georgia [49824583803](https://github.com/jeep-jim/AvtoCena/actions/runs/49824583803/artifacts/17042542299) завершился 03:05:21 с georgia_retained_gallery_unverified_gallery_regression_changed_cover: 1461 source requests, 4 gallery requests, 0 prepared generations, published=false, leaseReleased=true. ZIP и внутренний digest совпадают. Не повторять тот же сбор без подтверждения галереи, не обходить защиту. MyAuto retained 0/null не свежий. Предыдущий China [отказ 49798671540](https://github.com/jeep-jim/AvtoCena/actions/runs/49798671540/artifacts/17025708369): source 16.12 22:20:33, 275179 подготовлено, ошибка GET ACL, не принято. В main объединён [PR 1889](https://github.com/jeep-jim/AvtoCena/pull/1889) для staging проверенного run 68 без нового сбора; [CI 49870391820](https://github.com/jeep-jim/AvtoCena/actions/runs/49870391820) success, не принятие источника. Не инициировать пересекающиеся операции; проверить результат активного China и штатный guarded resume.

Korea [cron receipt 49865507392](https://github.com/jeep-jim/AvtoCena/actions/runs/49865507392/artifacts/17030379458): completed/not_due, published=false, leaseReleased=true; digest совпадает. **Новый отказ retention 01:07:14** [49867447995](https://github.com/jeep-jim/AvtoCena/actions/runs/49867447995/artifacts/17033190560): korea_ssh_closed, completed=false, pending=1, leaseReleased=true, digest совпадает. Предыдущий [49757114173](https://github.com/jeep-jim/AvtoCena/actions/runs/49757114173/artifacts/16978268511) korea_retention_protected и unresolved_pin; защита не снята. Причина закрытия SSH и фактическое число удалений в новом receipt не экспортированы. Диагностировать SSH и ссылки, не обходить retention. Europe [retention 49861837156](https://github.com/jeep-jim/AvtoCena/actions/runs/49861837156/artifacts/17029083253) protected, pending=1, deletedBytes=0. У ОАЭ due сегодня 09:52:28; до срока не пересобирать.

## Япония и публичная выдача

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) ZIP digest совпадает, published=true/accepted, runtime 9c045ef, источник China прежний. Последний detail report: 3091/3100 examined, 9 pending, moreInventoryPages=true, coverageComplete=false, leaseHeld=false, LIST/COUNT not_observed. Дополнительный sweep не запускался: [compaction 49880297407](https://github.com/jeep-jim/AvtoCena/actions/runs/49880297407) pending, China active; совместимость не подтверждена. Проверены ссылки Toyota и C-HR из japan.md: web запросы и health недоступны, прямой GET DNS failure. Публичное web-представление Europe 107537 против accepted 108687; время ответов и причина не доказаны, не считать индекс живой проверкой. Проверить точный COUNT и карточки после China restart; не переустанавливать №169. Прежние UX/продуктовые задачи и их доказательства сохранены по ссылке на предыдущий current.md.

## REG

[Физический диск 16.12 23:16:23](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/job/153583616701): перечитан оригинальный log, 176835047424/248735383552 bytes (71.09%), free 71883558912. Releases 78976401408; Europe 18155745280 и Korea 17957523456, по три поколения; не считать освобождаемыми без проверки защищённых ссылок. [Object Storage 23:28:10](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/artifacts/17023426458): 432259645056/1000000000000 bytes (43.226%), ZIP digest совпадает. Новый замер не найден, возраст менее суток. При росте и 80% диагностировать; только штатная retention, защита current/rollback, CRM, фото, энциклопедии. 

Действия контроля: только чтение и эта документация; никаких публикаций кода, запусков дополнительных циклов, удалений, изменений прав, lease/intent/checkpoint или retention. Следующий шаг — проверить завершение China, диагностировать повторный отказ Georgia changed_cover и защищённые поколения, восстановить штатное расписание; получить новые accepted receipts и проверить Japan LIST/COUNT.
