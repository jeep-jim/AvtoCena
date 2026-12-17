# Текущее состояние АвтоЦены

Контроль 17.12.2026, 17:08 Asia/Krasnoyarsk. Все даты местные. [Предыдущий контроль 16:07](https://github.com/jeep-jim/AvtoCena/blob/7afba03e7613fcf67d195259f1c10dbf8cf7f7f5/docs/markets/current.md). AGENTS.md: independent native cycles, lease/CAS, no legacy.

[Native freshness 16:14:10](https://github.com/jeep-jim/AvtoCena/actions/runs/50018122908/artifacts/17099296974): оригинальный ZIP SHA256 fd19e58afd20073d338fcdae50c182ca1926d45ad1420aacc39f07b9594a54f7 совпал; kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций; шесть intents committed/resolved, leases released на момент наблюдения. Последний cron самого observer 12:51:20; свежий follower не доказывает восстановление cron. Отчёт младше 75 минут, дополнительный observer не нужен.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49798671540_1 | 16.12 22:20:33 | 17.12 21:00 | not_due |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | schedule_missing; source not_due |
| ОАЭ | gen_uae_50011048235_1 | 17.12 15:57:56 | 19.12 15:57:56 | not_due; публичный каталог 28280 |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | schedule_missing; source not_due |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue; диагностический catch-up запущен |
| MyAuto | retained 0/null | неизвестно | неизвестно | incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | not_due |

UAE [принятое поколение](https://github.com/jeep-jim/AvtoCena/actions/runs/50011048235/artifacts/17098975578) независимо подтверждено freshness 16:14; [штатный цикл](https://github.com/jeep-jim/AvtoCena/actions/runs/50012942634/artifacts/17099251680) завершён 16:13:16 not_due, leaseReleased=true, published=false, ZIP digest совпал. Публичный /cars/uae теперь содержит 28280 и карточки (24 на странице), одновременно текст «Раздел временно недоступен» в полученном HTML; интерактивная выдача не проверена. Два retention followers [50016968745](https://github.com/jeep-jim/AvtoCena/actions/runs/50016968745/artifacts/17099012311) и [50018122796](https://github.com/jeep-jim/AvtoCena/actions/runs/50018122796/artifacts/17098987635) завершились needs_reconciliation / uae_retention_protected; pending=1, deletedObjects=0, leaseReleased=true, ZIP digests совпали. Не обходить защиту; проверить следующую штатную retention и её witness.

Georgia [49968152796](https://github.com/jeep-jim/AvtoCena/actions/runs/49968152796/artifacts/17096235937) перечитан: 1458 sourceRequests, 4 galleryRequests, changed_cover, published=false, leaseReleased=true, ZIP digest совпал. PR1893 уточнил диагностику unattempted/401/403/404/410 без снятия guard; первопричина пока не доказана. Проверены текущие workflow/entry, gallery diagnostic, обычная повторная due/lease, host locks и marker contract. UAE и Japan завершились, актуальных in_progress до запуска не было. Исторические queued legacy не запускались. Отдельный marker-only commit b20f0d270741500305a0844785658e6a216feac5 с единственным parent 7afba03e7613fcf67d195259f1c10dbf8cf7f7f5, diff ровно Georgia marker, CAS force=false успешен. [Новый Georgia 50027919284](https://github.com/jeep-jim/AvtoCena/actions/runs/50027919284) начат 17:07:45, in_progress; это не новое принятое поколение. Не дублировать и не повторять отказ без новой диагностики. Существующий непригодный saved source остаётся защищён; ограничения не менялись.

Korea last cron 12:49:13, Europe 09:50:27, Green 15:53:10, China 12:50:54. China retention pending=2, app image cleanup proof_invalid, registry IAM401 — ранее подтверждённые, новых доказательств восстановления нет.

## Япония и выпуск

[Japan resume 50016981745](https://github.com/jeep-jim/AvtoCena/actions/runs/50016981745/artifacts/17097358696), ZIP digest совпал: 16:08:58 paused_budget, checkpointVerified/leaseReleased=true, 95 examined, 1 freshReadback, storageRemaining=6, cumulative 3471/3500 examined, pending=29, moreInventoryPages=true, freshReadback=103, unconfirmed=3, sweep started 30.11 01:04:48, completedAt=null, oldest missed 16.10 16:50:09, dailySiteAttempts=4/100. LIST/COUNT not_observed, полная свежесть не доказана. Cron 10:18:55, schedule_missing. Toyota/C-HR контрольные URLs недоступны этому клиенту. Дополнительный Japan запуск сейчас не сделан: предыдущий штатно остановился на бюджете, Georgia in_progress; совместимость не подтверждена.

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) перечитан, ZIP digest совпал; accepted runtime 9c045ef, совпадает с текущими China/UAE; нового выпуска не подтверждено. Код не публиковался.

## REG

[Физический диск 16.12 23:16:23](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/job/153583616701): 176835047424/248735383552 bytes (71.09%), free 71883558912, лог перечитан. [Object Storage 23:28:10](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/artifacts/17023426458): 432259645056/1000000000000 bytes (43.226%), current versions only; оригинальный ZIP digest совпал. Новых storage-capacity artifacts нет, замеры младше суток. Не вычитать ранее очищенные байты как новый замер. При 80% диагностика, не принудительная очистка. Текущие/rollback, CRM, фото и энциклопедия защищены.

Далее: Georgia receipt/точный диагностический код, UAE retention, Japan LIST/COUNT и продолжение checkpoint, cron, REG новый замер по сроку. Lease/intent/checkpoint/права/бюджеты не сбрасывались, ручных удалений нет.
