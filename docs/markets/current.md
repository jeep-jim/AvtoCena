# Текущий шаг

Checkpoint: **30.11.2026, 05:23, Asia/Krasnoyarsk**. **Приёмка Японии ещё не подтверждена.** [Выпуск №67](https://github.com/jeep-jim/AvtoCena/actions/runs/46316615809) выполняется на controller **48adb19a3aff0b789d652a9ea638b62671596982**, marker **2326927b441ac435348f7c84a25eb6ce466a0efc**. Новый runtime **f26793ce858e5dc3e94fa706e3bca632ba2f893f**, tree **6010e0864ae1ad1be3b9effd8458ea465af236f8**. Последняя подтверждённая принятая версия — **5b1** / China generation13. [Выпуск66](https://github.com/jeep-jim/AvtoCena/actions/runs/46311001326) завершился rollback с recovered/retentionPreserved/leaseReleased=true. [Проверяемые доказательства](../operations/2026-11-30-japan-factory-body-recovery.json).

## Причина и текущая работа

В SUV≤160 все восемь LIST-страниц свежие, HTTP/source failure нет, но видны только **5 машин**. После ожидания60,004s те же5 карточек и те же8 receipts: ожидание не добавило чтений. Продолжение j2.k указывает sourcePage9/skip0. Это исчерпание ограниченного чтения широкого потока после локального отбора, не новое подтверждение supplier500. Первый переход24→48 для SUV не получен.

R6 реализует приоритет существующих17 подтверждённых полных/базовых chassis-форм из8 factory references. SQL делит кандидатов на IN и полный NULL-safe NOT IN хвост; локальный matcher остаётся authority. Порядок K preferred→K tail→U preferred→U tail привязан к query/registry/epoch курсором j3. Общий бюджет8 source reads сохраняется; manual/source-only/unknown tail не выбрасывается. Только default body+power; public COUNT и explicit sorts неизменны. Новые factory references не добавляются. Независимый review APPROVE. Локально116/116 runtime fixtures без skip; TypeScript exit0. Синтетическое воспроизведение5/192 исправлено до24→48 за≤2 LIST/page; полный набор58 уникальных машин55known+3unknown сохранён. Это не доказательство текущего supplier inventory.

Контроллер принимает j3 только в точном SUV+power browser journey; ordinary power/source-count/price guards остаются j2. Локально54/54 focused checks,0fail/skip, включая JS/Python parity и отказ неверного/обратного продолжения. Реальные source verifiers подтвердили чистый exact runtime,62/160 diff paths, оба binary diff SHA и protected paths/type-only emitted JS. Pin tests6/6. [Полный CI48](https://github.com/jeep-jim/AvtoCena/actions/runs/46316290913) завершён SUCCESS в05:17:55: controller contracts, exact runtime, native/typechecks и все required browser fixtures. Controller2302pass/13 historical-fixture skip/0fail; exact native960/960,91файл,0skip, compatibilityPatchApplied=false/runtimeRestored=true. Root отдельно проверил terminal outcome/exact head. В выпуске67 prehost steps1–18 success; образ собран/roundtrip проверен05:21:44, затем начался publish step21. Live acceptance ещё не подтверждена. Два дополнительных CI navigation/WebKit завершены SUCCESS на exact48; они не заменяют Japan exact-runtime gate. Release67 начал подготовку после controller gate; собственные полные prehost/native/browser и live gates сохранены.

Найдена отдельная ошибка сохранённого proof66: scalar COUNT observedAt21:08:03.101Z к финальному checkedAt21:38:13.780Z старше30минут на10,679s. Она не была thrown error66, но final revalidation=false. Реализован однократный реальный повтор прежнего price UI-сценария только при истёкшем COUNT и успешных остальных gates;75/75 focused/report tests,0skip, independent APPROVE. Общий checkedAt фиксируется после health; после browser.close проверяются flags/proofs без изменения времени. TTL/даты/validators не ослабляются; старый UI proof не получает новые timestamps.

## Что подтвердил выпуск66

Остальные22 Japan flags=true: plain/power/petrol/A4 и обе source-price сортировки прошли24→48 без дублей. Это не заменяет SUV gate. Числовая мощность60hp; Новокузнецк — список/деталь/preview601748RUB, доставка120000RUB, preview ephemeral/saved=false. Цена сортировки — FINISH JPY внутри power lanes, не глобальный delivered RUB. COUNT — source candidates, не точный admitted census.

REG image ready35,788s; host получил и проверил255697610bytes за7,057s. Start→functional7m19,073s. Core16m06s, job25m03s. Временный REG image cleanup и terminal app image cleanup подтверждены. Browser/runtime/timing/image bindings совпали; исходные oracle/host receipt bytes не входят в artifact, поэтому их полная независимая cryptographic revalidation не заявлена. Production photo decoding обычным браузером ещё не проверен.

[CI1885](https://github.com/jeep-jim/AvtoCena/actions/runs/46310726576) SUCCESS: controller2289pass/13 historical-fixture skip/0fail, native953/953 без skip,91 файл, typechecks/required browser fixtures. Это доказательство R5, не R6. Все source/rollback/live gates следующего выпуска сохраняются.

## Сохранённые исправления

R5 устранил потерю private body evidence при display-only AUDI→Audi через существующие registry normalizers; ID/year/trim/chassis/current reference остаются обязательны. [Независимые первичные factory доказательства](../operations/2026-11-30-japan-r4-independent-checks.json) сохранены. [Replay64](https://github.com/jeep-jim/AvtoCena/actions/runs/46307835035) actual admission на exact695 подтвердил5 known SUV на первой power-странице до pricing; он не доказывает полный live SUV result.

Controller1885 учитывает typed transient background GET lease ACL как отсутствие наблюдения. Это не renewal/authority. Foreground выполняет свежую проверку lease/ACL/owner/expiry/accepted/intent; privacy/schema/PUT/drift failures остаются fatal. Timeout45s, retries/TTL/CAS неизменны. Локально67/67, regression RED→GREEN и независимый APPROVE.

## Сохранённые карточки и Китай

[Proof refresh](https://github.com/jeep-jim/AvtoCena/actions/runs/46295058087) подтвердил1/1 свежую карточку; [обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220) —5/5, examined91, checkpoint/continuation/lease release. Осталось9 записей текущей страницы и следующие страницы; полного охвата нет. Cron17 * * * * UTC; существующие details≥6 и<7 суток, до20siteGET/партия и100/сутки, без LIST/COUNT обхода и подмены observedAt. Новый scheduled cached-detail проход в последней проверенной выборке runs ещё не наблюдён.

[China daily13](https://github.com/jeep-jim/AvtoCena/actions/runs/46238032535) принят до шестичасовой отмены postaccept cleanup. Fixd62 после публикации сохраняет cleanup очередь, not_due catch-up ограничен28минутами с резервом; полный остаток очистки не доказан. Daily14 guarded-cancelled. [Следующий scheduled daily](https://github.com/jeep-jim/AvtoCena/actions/runs/46313096797) завершился04:47:34 с china_refresh_control_refused на refresh_complete_source: sourcePrepared/published=false, leaseReleased=true, applicationBuilds/liveCatalogWrites/deletions0. Причина отказа control сверх отчёта пока не установлена. Queue:max/group/cancel:false сохраняются.

После принятия Японии не заменять base5b1 план одним code runtime: daily выбирает accepted runtime среди двух reviewed plans, unique-plan/predecessor guards остаются обязательны. Перед будущей заменой code plan требуется согласованное сохранение принятого runtime среди планов.

## Для завершения

Пройти полный CI и обычный live release точного R6. После принятия независимо проверить health SHA и браузер: Новокузнецк→бензин→до160→24→48→деталь, числовая мощность/согласованная цена; модели/source COUNT/SUV/обе сортировки, Back/scroll, фактически загруженные фото списка/галереи. Подтвердить accepted runtime/image/resolved state. Не выдавать protected-runner image requests или старую проверку фото5b1 за новую фото-приёмку.

AJ только Япония main/stats, год≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные данные, формулы, CRM, IDs и соседние рынки сохраняются. [Контракт](contract.md), [Япония](japan.md), [Китай](china.md).
