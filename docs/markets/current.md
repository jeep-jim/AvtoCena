# Текущее состояние АвтоЦены

Контроль 17.12.2026, 20:06 Asia/Krasnoyarsk. Все даты местные. [Предыдущий контроль 19:05](https://github.com/jeep-jim/AvtoCena/blob/816719e397a8e348ddb82f55875dd0bc18664c43/docs/markets/current.md). AGENTS.md: independent native cycles, lease/CAS, no legacy.

[Native freshness 20:06:18](https://github.com/jeep-jim/AvtoCena/actions/runs/50059654442/artifacts/17118758537): оригинальный ZIP SHA256 3e493abdf1b9be2ba8eb41bf9739c924d62bdab6960b868c6f9c37e68186d402 совпал; kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций. Шесть intents committed/resolved; Georgia held до 20:19:39, остальные released на момент отчёта. Собственный cron наблюдателя снова запустился 20:01:56, [отчёт 20:02:45](https://github.com/jeep-jim/AvtoCena/actions/runs/50058978521/artifacts/17118978057) также прочитан и digest совпал. Прямой endpoint истории workflow runs недоступен; использованы repository runs и event=schedule. Непрерывность расписания не доказана. Повтор наблюдателя не нужен.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49798671540_1 | 16.12 22:20:33 | 17.12 21:00 | not_due; cycle active |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | not_due; cron resumed |
| ОАЭ | gen_uae_50011048235_1 | 17.12 15:57:56 | 19.12 15:57:56 | schedule_missing; not_due |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | schedule_missing; not_due |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue; cycle active |
| MyAuto | retained 0/null | неизвестно | неизвестно | incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | schedule_missing; not_due |

Europe [50032844682](https://github.com/jeep-jim/AvtoCena/actions/runs/50032844682/artifacts/17105414556) cron 17:34:57, not_due, published=false, leaseReleased=true; [retention](https://github.com/jeep-jim/AvtoCena/actions/runs/50034345267/artifacts/17105313086) nothing_to_retire, pending=0, deleted=0. Оба ZIP digests совпали по предыдущему контролю. Korea [50058449870](https://github.com/jeep-jim/AvtoCena/actions/runs/50058449870/artifacts/17118963300) cron 19:59:10, not_due, published=false, leaseReleased=true; ZIP digest совпал; [retention 50059654370](https://github.com/jeep-jim/AvtoCena/actions/runs/50059654370) active на момент проверки. China [50058948406](https://github.com/jeep-jim/AvtoCena/actions/runs/50058948406) cron 20:01:46 active, проверка contracts, источник ещё not_due (21:00). UAE last cron 15:43:31, Green 15:53:10, Europe 17:34:57; пропуски сохраняются/возобновились.  Причина пропусков не установлена. UAE retention pending=1, uae_retention_protected и China pending=2, app image cleanup proof_invalid, registry IAM401 — предыдущие доказательства по ссылке выше, новых результатов нет.

Georgia [50027919284](https://github.com/jeep-jim/AvtoCena/actions/runs/50027919284) in_progress, [50031876314](https://github.com/jeep-jim/AvtoCena/actions/runs/50031876314) pending, last cron 17:29:38; job 154217849474 выполняет шаг обновления; новый native readback 20:06:18 подтвердил held lease до 20:19:39. AutoPapa 14600, MyAuto retained 0/null, coverageComplete=false. Нового принятого поколения нет; не дублировать. Предыдущая ошибка changed_cover и PR1893 diagnostic остаются в предыдущей записи; причина не доказана.

## Япония и выпуск

[Japan 50037704025](https://github.com/jeep-jim/AvtoCena/actions/runs/50037704025/artifacts/17106633210), ZIP digest совпал: cron 18:02:34, остановка 18:03:41 stopped_unconfirmed / japan_detail_refresh_fresh_readback_missing; 12 examined, 1 site request, 0 freshReadback, checkpointVerified/leaseReleased=true; cumulative 3483/3500 examined, pending=17, moreInventoryPages=true, freshReadback=103, unconfirmed=4, sweep started 30.11 01:04:48, completedAt=null, oldest missed 16.10 16:50:09, dailySiteAttempts=5. LIST/COUNT not_observed, полная свежесть не доказана. Не повторять немедленно после ошибки; Georgia active. Публичная главная повторно показывает Китай 275179, Green 512, Korea 120800, UAE 28280, Europe 108687, Georgia 14600, карточки и «Загружаем автомобили…» Япония; HTML также содержит «Раздел временно недоступен». Все три контрольных URL Japan (базовая комбинация, Toyota, C-HR) недоступны этому клиенту; интерактивный COUNT и наличие карточек без листания не проверены.

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) ZIP digest совпал; более нового release artifact нет; текущие China/UAE/Europe подтверждают serving runtime 9c045ef. Код не публиковался. Receipt release171 перечитан, digest совпал; Korea not_due подтверждает serving runtime 9c045ef.

## REG

Последний штатный read-only [REG disk 17.12 18:52:49](https://github.com/jeep-jim/AvtoCena/actions/runs/50046412115/job/154281479277): 180133978112/248735383552 bytes (72.42%), free 68584628224. Рост +3298930688 bytes против 16.12 23:16 (71.09%). До 80% ~18.85 GB. Разбивка: releases 90892611584 (+11916210176), China noDirectMount 51840700416 (+12654960640), mounted China 38541041664; Europe 12062466048, Korea 11888484352, UAE 2025611264; /var/www 21961199616 (+1469341696). Категории без прямого mount и Docker reclaimable не доказывают отсутствие ссылок. Лог disk повторно прочитан, нового замера нет. Никакой принудительной очистки. China retention pending=2 и host/image proof_invalid/IAM401 требуют штатной проверки защищённых ссылок, не обходить guards.

[Object Storage 17.12 19:03:56](https://github.com/jeep-jim/AvtoCena/actions/runs/50046412115/artifacts/17113385134): 433305086444/1000000000000 bytes (43.3305%), available 566694913556; +1045441388 bytes против 16.12 23:28. Оригинал повторно прочитан, ZIP SHA256 309925d618d038dd9364c60768b9ddc89627bb23d88c1005ee354faaf0750ee2 совпал; current-object-versions-only. catalog-generations 214129647590; catalog-other 146278719381 (9053330954 bytes modifiedLast24h, не чистый прирост). Текущие/rollback, CRM, фото и энциклопедию не трогать. При 80% диагностика, не принудительная очистка.

Далее: China due 21:00 и accepted receipt/очистка, Georgia receipt/точный диагностический код, Korea retention, Japan fresh readback и LIST/COUNT (не дублировать при активных конфликтующих работах; последняя ошибка не диагностирована), UAE retention, cron, REG замер по сроку. Lease/intent/checkpoint/права/бюджеты не сбрасывались, ручных удалений нет.
