# Текущее состояние АвтоЦены

Контроль 17.12.2026, 18:05 Asia/Krasnoyarsk. Все даты местные. [Предыдущий контроль 17:08](https://github.com/jeep-jim/AvtoCena/blob/029ba7d39ece09962c8374885671c569f4033668/docs/markets/current.md). AGENTS.md: independent native cycles, lease/CAS, no legacy.

[Native freshness 18:04:33](https://github.com/jeep-jim/AvtoCena/actions/runs/50037923569/artifacts/17107324687): оригинальный ZIP SHA256 8a7ae7ea62df673d5c6b87286637f1161be56e59c262461e24691f6ac8e4e660 совпал; kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций. Шесть intents committed/resolved, Georgia lease held до 18:18:10, остальные released. Последний cron observer 12:51:20, новые отчёты followers не означают восстановление собственного cron. Отчёт младше 75 минут, повтор не нужен.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49798671540_1 | 16.12 22:20:33 | 17.12 21:00 | not_due |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | schedule_missing; not_due |
| ОАЭ | gen_uae_50011048235_1 | 17.12 15:57:56 | 19.12 15:57:56 | schedule_missing; not_due |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | not_due; cron восстановился |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue; cycle active |
| MyAuto | retained 0/null | неизвестно | неизвестно | incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | schedule_missing; not_due |

Europe [50032844682](https://github.com/jeep-jim/AvtoCena/actions/runs/50032844682/artifacts/17105414556) cron 17:34:57, not_due, published=false, leaseReleased=true; [retention](https://github.com/jeep-jim/AvtoCena/actions/runs/50034345267/artifacts/17105313086) nothing_to_retire, pending=0, deleted=0. Оба ZIP digests совпали. Korea last cron 12:49:13, UAE 15:43:31, Green 15:53:10, China 12:50:54. Причина пропусков не установлена. UAE retention pending=1, uae_retention_protected и China pending=2, app image cleanup proof_invalid, registry IAM401 — предыдущие доказательства по ссылке выше, новых результатов нет.

Georgia [50027919284](https://github.com/jeep-jim/AvtoCena/actions/runs/50027919284) in_progress, [50031876314](https://github.com/jeep-jim/AvtoCena/actions/runs/50031876314) pending, last cron 17:29:38, held lease до 18:18:10. Нового принятого поколения нет; новый запуск не нужен. Предыдущая ошибка changed_cover и PR1893 diagnostic остаются в предыдущей записи; причина не доказана.

## Япония и выпуск

[Japan 50037704025](https://github.com/jeep-jim/AvtoCena/actions/runs/50037704025/artifacts/17106633210), ZIP digest совпал: cron 18:02:34, остановка 18:03:41 stopped_unconfirmed / japan_detail_refresh_fresh_readback_missing; 12 examined, 1 site request, 0 freshReadback, checkpointVerified/leaseReleased=true; cumulative 3483/3500 examined, pending=17, moreInventoryPages=true, freshReadback=103, unconfirmed=4, sweep started 30.11 01:04:48, completedAt=null, oldest missed 16.10 16:50:09, dailySiteAttempts=5. LIST/COUNT not_observed, полная свежесть не доказана. Не повторять немедленно после ошибки; Georgia active. Публичная главная содержит Китай 275179, Green 512, Korea 120800 и «Загружаем автомобили…» Япония; UAE /cars/uae 28280 и карточки; HTML также содержит «Раздел временно недоступен». Toyota/C-HR URL недоступны этому клиенту, интерактивный COUNT не проверен.

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) ZIP digest совпал; более нового release artifact нет; текущие China/UAE/Europe подтверждают serving runtime 9c045ef. Код не публиковался.

## REG

[Физический диск 16.12 23:16:23](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/job/153583616701): 176835047424/248735383552 bytes (71.09%), free 71883558912, лог перечитан. [Object Storage 23:28:10](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/artifacts/17023426458): 432259645056/1000000000000 bytes (43.226%), current versions only; ZIP digest совпал. Новых storage-capacity artifacts нет, замеры младше суток. При 80% диагностика, не принудительная очистка. Текущие/rollback, CRM, фото и энциклопедия защищены.

Далее: Georgia receipt/точный диагностический код, Japan fresh readback и LIST/COUNT, UAE retention, cron, REG замер по сроку. Lease/intent/checkpoint/права/бюджеты не сбрасывались, ручных удалений нет.
