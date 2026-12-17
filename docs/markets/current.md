# Текущее состояние АвтоЦены

Контроль 17.12.2026, 16:07 Asia/Krasnoyarsk. Все даты местные. [Предыдущий контроль 15:07](https://github.com/jeep-jim/AvtoCena/blob/f6e45ee9d6098fea37f1b5238d8c5186c2949151/docs/markets/current.md). AGENTS.md: independent native cycles, lease/CAS, no legacy.

[Native freshness 15:55:42](https://github.com/jeep-jim/AvtoCena/actions/runs/50014837956/artifacts/17097156936): оригинальный ZIP SHA256 c6dd4629d663df742137b344332ab2b31bdfa851bdb77e3053f8d38a4842b79f совпал, kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций; все шесть intents committed/resolved, UAE lease held на момент наблюдения, остальные released. Cron самого observer последний 12:51:20, пропуски; новые отчёты от workflow_run, включая 15:32 и 15:55. [Follower после UAE 50016968759](https://github.com/jeep-jim/AvtoCena/actions/runs/50016968759) уже in_progress; не дублировать.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49798671540_1 | 16.12 22:20:33 | 17.12 21:00 | not_due |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | schedule_missing; source not_due |
| ОАЭ | gen_uae_50011048235_1 | 17.12 15:57:56 | 19.12 15:57:56 | accepted по cycle receipt 16:06:50, follower pending |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | schedule_missing; source not_due |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue, повторный отказ |
| MyAuto | retained 0/null | неизвестно | неизвестно | incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | schedule восстановлен, not_due |

UAE [50011048235 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/50011048235/artifacts/17098975578) SHA256 bc502d033aa63207db5e81d7443347b141868da8253f1f59a684bd2873d5472d совпал; published/completed/leaseReleased=true, 28280 rows, sourceReused=false, runtime 9c045ef, rollback прежнее поколение сохранено; retention pending=1, follower [50016968745](https://github.com/jeep-jim/AvtoCena/actions/runs/50016968745) pending. Следующий штатный UAE [50012942634](https://github.com/jeep-jim/AvtoCena/actions/runs/50012942634) in_progress после catch-up, не дублировать. Публичный /cars/uae ещё показывает 28778 и fallback; новое поколение в браузере не подтверждено, publicLogistics tariffVerified=false/no_eligible_card.

Georgia [49968152796](https://github.com/jeep-jim/AvtoCena/actions/runs/49968152796/artifacts/17096235937) завершён 15:31:40, 1458 sourceRequests, 4 galleryRequests, повторный georgia_retained_gallery_unverified_gallery_regression_changed_cover, published=false/leaseReleased=true; ZIP digest совпал. PR1893 добавил диагностические варианты unattempted/401/403/404/410 без снятия guard; причина прежнего отказа не доказана. Не повторять слепой сбор; дождаться освобождения UAE общего host publish, проверить текущий workflow/entry и диагностику. [Georgia retention](https://github.com/jeep-jim/AvtoCena/actions/runs/49994307173/artifacts/17094209461) nothing_to_retire, pending=0. [Green cycle](https://github.com/jeep-jim/AvtoCena/actions/runs/50014566788/artifacts/17096109333) schedule 15:53:10, not_due/sourceRequests=0, [retention](https://github.com/jeep-jim/AvtoCena/actions/runs/50014837852/artifacts/17097696782) nothing_to_retire/pending=0; ZIP digests совпали. Korea last cron 12:49:13, Europe 09:50:27. China retention pending=2, app image cleanup proof_invalid, registry IAM401 — предыдущие доказательства в контроле 15:07; не менять права.

## Япония и публичная выдача

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) перечитан, accepted runtime 9c045ef, совпадает с UAE/China; нового выпуска не подтверждено. Detail sweep 3376/3400 examined, pending=24, moreInventoryPages=true, freshReadback=102, unconfirmed=3, started 30.11 01:04:48, completedAt=null, oldest missed 16.10 16:50:09, leaseHeld=false, dailySiteAttempts=3/100; LIST/COUNT not_observed. После проверки обычного Japan entry/workflow, отдельного cache/checkpoint CAS, отсутствия active Japan и выпуска, точный marker-only commit 0423365e9725104b964c30e754aa6309809dd992 с parent edb501342690da06cbb84ac5ece82b08ab6f39ea принят CAS force=false. [Japan resume 50016981745](https://github.com/jeep-jim/AvtoCena/actions/runs/50016981745) in_progress, результат не готов; бюджет/lease/checkpoint не менялись. Главная публичная страница показывает China 275179, Green 512 и Japan «Загружаем автомобили…» с fallback; контрольные Toyota/C-HR URLs недоступны. Не считать cache sweep доказательством LIST/COUNT.

## REG

[Физический диск 16.12 23:16:23](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/job/153583616701): 176835047424/248735383552 bytes (71.09%), free 71883558912. [Object Storage 23:28:10](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/artifacts/17023426458): 432259645056/1000000000000 bytes (43.226%), current versions only. Оригиналы перечитаны, ZIP digest совпал, новых storage-capacity artifacts нет, младше суток. При 80% только диагностика. Текущие/rollback, CRM, фото и энциклопедия защищены; освобождённые ранее байты не вычитать как свежий замер.

Действия: прочитаны AGENTS/current/Japan docs, workflows/entry, история runs, оригиналы freshness, Georgia/UAE/Green cycle/retention, release171, storage и disk log. Код не публиковался, lease/intent/checkpoint/права не сбрасывались, ручных удалений нет. Только штатный Japan marker; UAE marker уже был в main. Далее — observer после UAE, публичная выдача, Georgia диагностика, результаты Japan/retention, cron и новый REG замер по сроку.
