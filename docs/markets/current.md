# Текущее состояние АвтоЦены

Контроль 17.12.2026, 07:05 Asia/Krasnoyarsk. Все даты ниже — Asia/Krasnoyarsk. [Предыдущий контроль 06:05](https://github.com/jeep-jim/AvtoCena/blob/7a8c1b45e5fb4943f1b5c7ef7d3e8649642166bb/docs/markets/current.md), [полная прежняя история](https://github.com/jeep-jim/AvtoCena/blob/dc7f603ef1535d77977fa069e7e6635d767f6b81/docs/markets/current.md). AGENTS.md: независимые native cycles, lease/CAS, no legacy.

## Принятые источники

[Native freshness 07:04:34](https://github.com/jeep-jim/AvtoCena/actions/runs/49937622235/artifacts/17062283145), оригинальный ZIP SHA256 0c94ab54132c6434f6bc96cdf3b7a84a144b32d35ce18f7fdc5f842554c0c76b совпадает, kind native-market-freshness-v1, exit1, 87 GET, 0 мутаций. Все шесть intents committed/resolved; Georgia lease held до 07:10:08, остальные released на момент отчёта. Плановый observer восстановился 07:03:45, Korea 07:02:15, Japan detail 06:06:41. UAE/Europe/Green снова schedule_missing (два интервала), причина неизвестна; source not_due.

| Рынок | Принятое поколение | Source | Due | Состояние |
|---|---|---|---|---|
| Китай | gen_china_49798671540_1 | 16.12 22:20:33 | 17.12 21:00 | accepted / not_due / active cron |
| Корея | gen_korea_49710459422_1 | 16.12 11:50:37 | 18.12 11:50:37 | not_due / active cron |
| ОАЭ | gen_uae_49446912070_1 | 15.12 09:52:28 | 17.12 09:52:28 | not_due / schedule_missing |
| Европа | gen_europe_49792620961_1 | 16.12 20:16:39 | 18.12 20:16:39 | not_due / schedule_missing |
| AutoPapa | gen_georgia_48038561152_1 | 06.12 17:42:25 | 08.12 17:42:25 | overdue / active cycle |
| MyAuto | retained 0/null | неизвестно | неизвестно | coverage incomplete |
| Зелёный угол | gen_green_49503245166_1 | 15.12 16:06:11 | 18.12 16:06:11 | not_due / schedule_missing |

China [49916664836](https://github.com/jeep-jim/AvtoCena/actions/runs/49916664836/artifacts/17059644502) accepted/published=true, acceptedAt 06:16:31 по observer; finished 06:17:34, leaseReleased=true. Повторно использовано подготовленное поколение run49798671540, без нового application build. Именно source 16.12 22:20:33 принят, не более поздний подготовленный 17.12 02:48:13 (прежний rollback). Host cleanup retiredContainers=1, filesDeleted=7, freedBytes=12654392215. App image cleanup pending/proof_invalid, china_host_app_image_exception_timeout_assert_protected; retention pending=3, 0 object deletions. [Follower retention 49930015529](https://github.com/jeep-jim/AvtoCena/actions/runs/49930015529/artifacts/17060380655) superseded, leaseReleased=true, не доказательство удаления. ZIP digests совпадают. Новый обычный [China cron 49937595083](https://github.com/jeep-jim/AvtoCena/actions/runs/49937595083) и [Korea cron 49937375636](https://github.com/jeep-jim/AvtoCena/actions/runs/49937375636) active, не дублировать; Georgia [49924243237](https://github.com/jeep-jim/AvtoCena/actions/runs/49924243237) active с 05:45:44, accepted без изменений. Прежняя ошибка changed_cover [49824583803](https://github.com/jeep-jim/AvtoCena/actions/runs/49824583803/artifacts/17042542299), исправление не доказано. Проверены пять active statuses; конфликтующих новых release не видно в текущем списке. Никакого ручного catch-up.

Europe/Korea retention ранее protected, без удаления; UAE/Georgia/Green nothing_to_retire (ссылки в предыдущем контроле). Новый [Container registry retention 49928778316](https://github.com/jeep-jim/AvtoCena/actions/runs/49928778316/job/153886459389) завершился 06:11 с IAM failed: 401; точная причина отказа авторизации неизвестна. Не менять права и не обходить защиту.

## Япония и публичная выдача

[Release171 receipt](https://github.com/jeep-jim/AvtoCena/actions/runs/49604513923/artifacts/16958683200) перечитан: published=true/accepted, runtime 9c045ef, совпадает с accepted runtime China в новом observer. Не переустанавливать №169. [Detail sweep 49928006457](https://github.com/jeep-jim/AvtoCena/actions/runs/49928006457/artifacts/17060045044) 06:08:42 paused_budget, 3187/3200 examined, 13 pending, moreInventoryPages=true, coverageComplete=false, 0 siteRequests в этом запуске, checkpointVerified=true/leaseReleased=true. Sweep started 30.11 01:04, overdue; LIST/COUNT not_observed. Не объявлять свежесть по detail. Не повторять конфликтующий sweep во время активных циклов; прежняя compaction deferred (см. предыдущий контроль).
Обе контрольные ссылки Toyota/C-HR из japan.md и /cars/china недоступны через web, прямой запрос C-HR DNS error; главная показывает старые 276481 China, 512 Green, Japan «Загружаем автомобили…» и «Раздел временно недоступен»; /cars/europe в поиске 107537. Динамика/актуальность HTML не доказаны, не считать доказательством свежести либо регрессии. Публичная проверка после China restart открыта.

## REG

[Физический диск 16.12 23:16:23](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/job/153583616701): 176835047424/248735383552 bytes (71.09%), free 71883558912. Последний полный замер; новый China receipt сообщает освобождение 12654392215 bytes, но это не новый полный замер. [Object Storage 23:28:10](https://github.com/jeep-jim/AvtoCena/actions/runs/49843640651/artifacts/17023426458): 432259645056/1000000000000 bytes (43.226%). Оригиналы перечитаны, возраст менее суток; не экстраполировать текущую занятость. Причины прежнего роста и protected generations см. предыдущий контроль; current/rollback, CRM, фото, энциклопедия неприкосновенны.

Действия: проверены оригинальные ZIP и логи, AGENTS/current и workflows, история/active statuses и публичные ссылки. Дополнительные циклы не запускались: China/Korea/Georgia active, observer свежий, UAE/Europe/Green not_due. Код не публиковался, ничего не удалялось, lease/intent/checkpoint/права не менялись. Следующий шаг: подтвердить публичную выдачу China и Japan COUNT/LIST после restart, завершение Georgia и причину changed_cover, восстановить cron UAE/Europe/Green, диагностировать image/registry retention, повторный штатный замер REG. UAE due сегодня 09:52:28.
