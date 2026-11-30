# Текущий шаг

**30.11.2026, Asia/Krasnoyarsk — поручение владельца: единый стиль счётчиков рынков и полное удаление интеграции Яндекс Метрики/Директа.** Проверенный runtime `247338884dfe0cbc5b084093336901dbe520d274` опубликован в отдельной исходной ветке; дерево `7d13f33dc38093b6ef4a3680f51d9c531d940b7b`, родитель — принятый `cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11`. Это ещё не публикация сайта. Удалены клиентские трекеры/предупреждения, рекламные цели/отчёты/настройки CRM и соответствующие фоновые задания; общий счётчик получил жирность 700 и нижнее выравнивание. Данные клиентов, обязательное согласие на заявку, Telegram, формулы и принятые рынки сохранены. [Точный статус и проверки](../operations/2026-11-30-yandex-retirement.json).

Локально: backend29/29, клиент заявки1/1, счётчики22/22, зеркалирование изменений в main17/17; web+engine types PASS. Браузерные сборки скомпилированы; локальный Chromium отсутствует, cloud browser вернул Page.enable timeout. Пять прежних браузерных сценариев и все функциональные/защитные проверки включены в обязательный удалённый CI. Далее: принять точный controller CI и выпустить этот runtime через штатный контроллер с сохранением cf0 для возврата.

**Последний принятый production — выпуск70:** [run46345127546](https://github.com/jeep-jim/AvtoCena/actions/runs/46345127546), completed/published=true, status=accepted, retentionPreserved/leaseReleased=true. Runtime `cf0f5c07cb33ca77d9ef3f0129d1ffb8cf1dcc11`, image `sha256:b8c94846facce7815ab17ef960fef81e16309d233bd4cfe4c1618490dadfb096`, China generation `gen_china_46238032535_1`. Независимый текущий `/api/health` HTTP200 подтвердил cf0. Выпуск69 откатился; старые записи ниже описывают предшествующую приёмку67 и не заменяют факт принятого70.

## Принятый выпуск 67

Checkpoint: **30.11.2026, 05:47, Asia/Krasnoyarsk**. **Япония принята на production и независимо проверена обычным браузером.** [Выпуск №67](https://github.com/jeep-jim/AvtoCena/actions/runs/46316615809) завершён SUCCESS: completed/published=true, status=accepted, retentionPreserved/leaseReleased=true. Runtime **f26793ce858e5dc3e94fa706e3bca632ba2f893f**, tree **6010e0864ae1ad1be3b9effd8458ea465af236f8**; controller **48adb19a3aff0b789d652a9ea638b62671596982**, marker **2326927b441ac435348f7c84a25eb6ce466a0efc**. [Проверяемый итоговый отчёт](../operations/2026-11-30-japan-release67-acceptance.json).

## Принятый результат

Принят тот же China generation **gen_china_46238032535_1** с новым runtime; image **sha256:8dcccb5452aa266a2208e6c2494d8d8a347bec096fb2a7eb778738094379c73c**. Точные readback accepted/intent/lease обязательны в завершившемся пути контроллера. Pending reservation снята, публикация resolved, lease освобождён. Host cleanup completed: один прежний контейнер удалён; rollback-образ 5b1 сохранён. Время — наблюдение, speedGateRequired=false. Итоговый отчёт завершён **05:37:40**, job —05:37:52; весь job 23m50s, publish 15m57s.

Полная живая приёмка: **23 обязательных Passed flags=true**. Независимые JS и Python host validators прошли на сохранённых исходных proofs без изменения времени. SUV≤160 **24→48**,0 дублей,48 SUV с известной мощностью 116–150; j3.k.p, два свежих source receipts на страницу, partial/stale/interrupted=false. A4 оба сценария24→48 с j2; обе source-price сортировки и source COUNT прошли. Price COUNT на финальной проверке был возрастом 3m33,440s, повтор не потребовался. Расчётный пример: список/карточка/preview **601 748 RUB**, Новокузнецк, доставка 120 000 RUB, source/input/request power 60 hp; preview ephemeral=true/saved=false.

Root отдельно проверил обычный Chrome **05:41–05:44**. Health отдаёт exact f267. Новокузнецк→бензин→≤160→24→48:48 разных карточек, исходный порядок сохранён,48 числовых мощностей ≤160. Toyota Harrier 240G L Package LTD 2011: список/карточка/диалог курса **1 739 465 RUB**, доставка 120 000, мощность 160; фото 1 и 2 галереи реально декодированы 640×480. Back сохранил город/фильтры/48 карточек и выбранную карточку в viewport на scrollY 4663. В рекомендациях первоначальная partial-подсказка исчезла после одного обычного «Повторить».

Независимый обычный SUV≤160: **24→48 без дублей**, прежние 24 сохранены, мощности 116–150; j3 продолжение sourcePage 2/skip 10 → 3/skip 15. После прокрутки **48/48 фотографий декодированы**,0 failed/0 pending. Это проверка конкретной выдачи, не всех фото поставщика. Мобильные сценарии проверены release/CI; отдельной обычной мобильной проверки root в этом проходе не было.

## Что исправлено и проверено до выпуска

R6 устранил исчерпание восьми LIST-чтений широкого потока: в выпуске 66 после 192 исходных строк оставались 5 SUV, ожидание не добавляло чтений. Для default body+power теперь первыми читаются существующие 17 подтверждённых chassis-форм из 8 factory references; полный NULL-safe хвост сохраняется, локальный matcher остаётся authority. Порядок K preferred → K tail → U preferred → U tail связан с query/registry/epoch курсором j3. Общий бюджет 8 LIST/request сохраняется; public COUNT и explicit sorts не менялись. [Историческая диагностика и R6 CI](../operations/2026-11-30-japan-factory-body-recovery.json).

[Полный CI48](https://github.com/jeep-jim/AvtoCena/actions/runs/46316290913) SUCCESS: controller 2302 pass/13 historical-fixture skip/0 fail; exact native **960/960**,91 файл, 0 skip, compatibilityPatchApplied=false/runtimeRestored=true; web/engine typechecks и все required browser fixtures прошли. Локальные R6 runtime 116/116; controller cursor 54/54; freshness/finalization 75/75; source verifiers подтвердили 62/160 diff paths и защищённые файлы. Два дополнительных navigation/WebKit CI на exact 48 также SUCCESS. Все source/functional/state/rollback gates сохранены.

COUNT «В базе аукционов» остаётся верхней оценкой исходных кандидатов; это не точный admitted census. Сортировка — FINISH JPY внутри групп известной/неизвестной мощности, не глобальная delivered RUB. Полный обход AJ не выполнялся. Независимая повторная проверка валютных ставок/формул не заявляется: проверены неизменность и согласованность расчётного пути.

## Операционные остатки

[Cached-detail proof](https://github.com/jeep-jim/AvtoCena/actions/runs/46295058087) подтвердил 1/1; [обычный проход](https://github.com/jeep-jim/AvtoCena/actions/runs/46295640220) — 5/5, examined 91, checkpoint/continuation/leaseReleased. Осталось 9 записей страницы и следующие страницы; полного охвата нет. Cron17 * * * * UTC; только существующие details ≥6 и <7 суток,20 site GET/партию и 100/сутки, без LIST/COUNT обхода и подмены observedAt. Scheduled cached-detail запуск в последней проверенной выборке ещё не подтверждён; installed cron не выдаётся за доказанное выполнение.

[China daily13](https://github.com/jeep-jim/AvtoCena/actions/runs/46238032535) был принят до шестичасовой отмены postaccept cleanup. Fix d62 после принятия сохраняет cleanup очередь; not_due catch-up ограничен 28 минутами с резервом. Лимит платформы не объявлен снятым; полный остаток очистки не доказан. Daily14 guarded-cancelled. [Scheduled daily15](https://github.com/jeep-jim/AvtoCena/actions/runs/46313096797) завершился04:47:34 с china_refresh_control_refused на refresh_complete_source, sourcePrepared/published=false, leaseReleased=true, applicationBuilds/liveCatalogWrites/deletions 0. Более точная причина control отказа не установлена. Queue:max/sharedgroup/cancel:false сохранены. Принятое поколение 13 остаётся действующим.

**После принятия не заменять base 5b1 план одним code runtime.** Daily выбирает accepted runtime среди двух reviewed plans; pricing 64c сохраняется. Перед будущей заменой code plan требуется согласованное сохранение принятого f267 среди проверяемых планов, с прежними unique-plan/predecessor guards.

Функциональная приёмка выпуска Японии закрыта. Следующие отдельные операционные задачи — подтвердить scheduled cached-detail проход и выяснить refusal China daily15; не повторять исправленный release67 без новой причины. Следующий рынок по общему плану — Корея.

AJ только Япония main/stats, год ≥2008, реальный IP, без дампа/зеркала. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние данные сохранены. [Контракт](contract.md), [Япония](japan.md), [Китай](china.md).
