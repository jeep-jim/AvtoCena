# Текущее состояние АвтоЦены

Контроль 17.12.2026, 15:07 Asia/Krasnoyarsk. Все даты — Asia/Krasnoyarsk. [Предыдущий контроль 14:05](https://github.com/jeep-jim/AvtoCena/blob/4bcdefb4715a2f20a2df75f8af40c00d365853b1/docs/markets/current.md). AGENTS.md: independent native cycles, lease/CAS, no legacy.

[Native freshness 15:07:12](https://github.com/jeep-jim/AvtoCena/actions/runs/50006740388/artifacts/17093154822): проверен оригинальный ZIP SHA256 7ddcf8530cba93f49dcaa26cf6f55864cae305be35ad935dc30d40e68d76aed6, kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций. Последний cron observer 12:51:20 [49987031400](https://github.com/jeep-jim/AvtoCena/actions/runs/49987031400), пропуски расписания, причина неизвестна. Прежний отчёт 13:29:38 старше 75 минут. После проверки main/tree/GET-only реализации, отсутствия активного наблюдателя и точного marker-only diff, CAS без force успешно запустил observer 50006740388. Не повторять. Все шесть intents committed/resolved, Georgia lease held до 15:18:28 на момент наблюдения; остальные released.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49798671540_1 | 16.12 22:20:33 | 17.12 21:00 | not_due |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | schedule_missing снова; source not_due |
| ОАЭ | gen_uae_49446912070_1 | 15.12 09:52:28 | 17.12 09:52:28 | overdue 5ч14м44с; cron 10:27–14:27 отсутствуют |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | schedule_missing, source not_due |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue / cron in_progress |
| MyAuto | retained 0/null | неизвестно | неизвестно | incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | schedule_missing, source not_due |

China [49916664836](https://github.com/jeep-jim/AvtoCena/actions/runs/49916664836/artifacts/17059644502) accepted 06:16:31, host freed 12654392215 bytes; app image cleanup pending/proof_invalid. [China cron 49986974130](https://github.com/jeep-jim/AvtoCena/actions/runs/49986974130/artifacts/17087618073) not_due, retention 844 objects/1351964940 bytes, pending=2. Korea/Europe/UAE/Green retention nothing_to_retire/pending=0, Georgia retention 49994307173 pending. Registry retention IAM 401, права не менять. Предыдущие точные отчёты и очистки в контроле 14:05.

Georgia [49968152796](https://github.com/jeep-jim/AvtoCena/actions/runs/49968152796) schedule 10:30:17, in_progress, шаг refresh/publish активен, logs 404. Lease продлена до 15:18:28. Предыдущий отказ [49924243237](https://github.com/jeep-jim/AvtoCena/actions/runs/49924243237/artifacts/17074451564) georgia_retained_gallery_unverified_gallery_regression_changed_cover; причина отсутствия подтверждённой галереи не установлена. AutoPapa 14600, MyAuto retained_previous 0/null. UAE entry/workflow перепроверены, независимая lease, но host publish; конфликт с активным Georgia не исключён, catch-up не инициировать до безопасного освобождения. Korea last cron 12:49:13, Europe 09:50:27, Green 08:55:33. Новых принятых поколений нет.

## Япония и публичная выдача

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) оригинальный ZIP перечитан, published=true/accepted runtime 9c045ef, совпадает с accepted China runtime; более новый release не подтверждён. [Detail sweep 49966572239](https://github.com/jeep-jim/AvtoCena/actions/runs/49966572239/artifacts/17076174765) paused_budget, checkpointVerified/leaseReleased=true. Новый observer: 3376/3400 examined, pending=24, moreInventoryPages=true, freshReadback=102, unconfirmed=3, sweep started 30.11 01:04:48, completedAt=null, oldest missed 16.10 16:50:09, leaseHeld=false, dailySiteAttempts=3, coverageComplete=false. LIST/COUNT not_observed. [Japan compaction 50003389811](https://github.com/jeep-jim/AvtoCena/actions/runs/50003389811/artifacts/17092985027) 14:46:55, bounded_partial, 20 expired entries / 98327 logical bytes, current/rollback verified, checkpoint saved, 0 object keys deleted; ZIP SHA256 a9f26cf20ce609f4c85c84d6883f180cf70287ffced025732197f8d80f8cde53 совпал. Не считать это свежим LIST/COUNT.

Публичный https://avtocena.com/cars/uae при открытии возвращает и fallback «Раздел временно недоступен», и 28778 с карточками. Это не полноценная браузерная проверка и не доказательство свежего источника. /cars и Toyota/C-HR контрольные URL из japan.md недоступны инструменту; точный COUNT и LIST без ручного листания не подтверждены.

## REG

[Физический диск 16.12 23:16:23](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/job/153583616701): 176835047424/248735383552 bytes (71.09%), free 71883558912. [Object Storage 23:28:10](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/artifacts/17023426458): 432259645056/1000000000000 bytes (43.226%), current object versions only. Оригиналы перечитаны, ZIP digest совпал, новых storage-capacity artifacts нет, замеры младше суток. Освобождение при очистке не равно новому замеру. Current/rollback, CRM, фото и энциклопедия защищены.

Действия: AGENTS/current/Japan docs, observer/UAЕ entry/workflow, policy, история runs и оригинальные ZIP свежести (старый и новый), Japan compaction, storage-capacity/release171 и disk log проверены. Только marker-only observer, код не публиковался, lease/intent/checkpoint/права не сбрасывались, вручную ничего не удалялось. Далее — результат Georgia, безопасный UAE catch-up, восстановление cron, LIST/COUNT и полный REG замер.
