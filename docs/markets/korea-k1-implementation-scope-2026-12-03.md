# Корея K1: границы первого независимого пути

Дата: 03.12.2026, Asia/Krasnoyarsk. Предлагаемое место в репозитории: `docs/markets/korea-k1-implementation-scope-2026-12-03.md`.

**Результат этой работы — проверенный по исходникам план K1. Код K1 не реализован, production и поставщики не опрашивались.** До подтверждения resource P0 выполнять только подготовку контрактов, изолированный код и offline fixtures; не запускать новый intake, передачу большого поколения, cutover или расписание. Основание: [утверждённый план](2026-12-03-completion-and-korea-plan.md), [stage0](korea-stage0-2026-12-03.md), [правила Кореи](korea.md), [общий контракт](contract.md), [P0 и миграция](migration-plan.md).

## 1. Точные основания, без смешивания controller и приложения

| Обозначение | Проверенный Git commit | Назначение |
| --- | --- | --- |
| A5 | `a5b281d3027721ded5a408922f015cb0b322bf67` | Controller, текущие scripts/workflows и утверждённые документы. |
| C69 | `69b4e127f79fd0428259a26bf9f84c42ebe91ce3`, tree `054f28f3b1675f9d2e5876d428269a0a58b62aa5` | Основание будущих application changes. Этот документ не утверждает завершение его установки. |
| H7 | `7f9165125edc773221da8e17a5ed39f3592db31c` | Исторический материал только для paid-report reader, публичной проекции и UI; не основание для установки старого runtime. |

Локальный `git diff 9171d1b33d5ba543c2ee81b9bd83761a0ef9649a C69 -- apps packages services scripts tests/browser/dealer-selection.mjs` показал только dealer browser test. Application-файлы, прочитанные из exact9171, тем самым соответствуют C69. A5 и C69 нельзя объединять копированием всего дерева A5 в приложение.

## 2. Подтверждённые пробелы в коде

| Факт исходника | Практическая граница K1 |
| --- | --- |
| [A5 `market-policy.mjs`][policy] уже задаёт Korea `minimumYear:2014`, `intervalDays:2`. [A5 `paidEncarRequest()`][intake] принудительно передаёт `year_from:2022, for_sale:1`. | Новый Korean collector получает фиксированную область 2014+; существующий legacy entry не расширять заранее, пока он ещё может запускаться. |
| В том же intake receipt v1 связывает provider/run/attempt/producer SHA, страницы и время, но не содержит query scope. `paidEncarSavedPageVerifier()` допускает отдельно распознанный старый формат без новых receipts. | Ввести новый versioned source contract с query-scope digest. Старый snapshot нельзя автоматически объявить полным 2014+. Legacy downgrade не разрешён в новом пути. |
| [C69 `catalogInventoryAgeDecision()`][admission] применяет к Корее общий cutoff последних шести лет; [C69 `catalogMinYearForMarket()`][quality] делает то же. | Отдельная Korea-ветка 2014+ нужна и admission, и reader/индексам. Китай, Япония, Европа и остальные рынки сохраняют свои правила. |
| [A5 `catalog-publish-market.mjs`][publisher] использует `catalog/import-lock.json` и `persistCatalogOffers`; [C69 `storage.ts`][storage] переключает общий `catalog/manifest.json` и записывает `catalog/previous-manifest.json`. | Новый Korean writer не вызывает эту публикацию. Просто убрать проверки соседей из неё недостаточно. |
| [A5 `china-state.mjs`][china-state] и [generation storage][china-generation] жёстко связаны с `market:'china'`, China keys и release proofs. | Использовать как проверенный образец CAS/create-only/lease, а не переименовывать действующий China state или ослаблять его валидаторы ради Кореи. |
| [C69 report route][retired-route] возвращает 410 `source_retired`. [H7 reader][old-reader] связывает ID/lot/observedAt, checksums, controls и смену generation, но читает общий manifest. [H7 route][old-route] всё ещё имеет AJ fallback. | Переносить reader/projection/UI выборочно; endpoint создать только для paid data. Старый AJ route не возвращать. |
| [C69 recommendations][recommendations] вызывают `readAjesResolvedPublic` для японской группы и передают pricing callback. [C69 pricing][pricing] защищает замороженную цену именно China-local offers. | Для Korea добавить отдельный saved-only путь и проверяемый prepared-price guard. Открытие Korean карточки не должно собирать AJ/другой рынок или запрашивать новый курс. |
| [C69 detail reader][detail] и [display][display] имеют отдельный prepared-China путь; `prepared-china-detail-city.ts` и `InlineOfferParameters.tsx` закрепляют город для этого пути. | Korean list/detail/recommendations и клиентское состояние города нужно связать явно; добавления только server-side цены недостаточно. |

## 3. Минимальные изменения по границам

`NEW` ниже означает предлагаемый новый файл, а не уже существующий код. Общие библиотеки остаются прежними; новые функции получают зависимости через параметры, чтобы полный сценарий работал с fake storage и без сети. Реализацию разделить на три проверяемых части; workflow и production entry до P0 не включать.

| Часть | Точные файлы / граница | Содержание изменения |
| --- | --- | --- |
| K1a: годы и source | `NEW apps/web/lib/catalog/korea-year-policy.ts`; C69 `inventory-admission.ts`, `offer-quality.ts`; `NEW scripts/catalog-next/korea-contract.mjs`, `korea-intake.mjs` | Korea-only 2014+, без скользящего cutoff; runtime policy проверяется на равенство утверждённому `marketPolicy('korea')`. Новый client фиксирует Encar/2014/for-sale и controls; source v2 связывает всю область запроса с receipts. Общий Auto API client допустим как неизменённая транспортная библиотека, без изменения China caller. |
| K1a: состояние | `NEW scripts/catalog-next/korea-state.mjs` | Только Korean accepted/intent/lease keys, owner/epoch/nonce, conditional writes, подтверждение неопределённого результата чтением, идемпотентность, разрешённый rollback. Пока только проверяемый adapter и fake-store сценарии; не новый автоматический production вход. |
| K1b: подготовка | `NEW scripts/catalog-next/korea-prepare.mjs` и `korea-generation-storage.mjs` | Потоковый saved-source проход, dispositions, прежние Encar ID, snapshot контекста расчёта, готовые цены/индексы/отчёты, immutable manifest. Переиспользовать pure mapper из `scripts/lib/paid-encar-offer.mjs` и проверенные report preparation helpers; не импортировать исполняемый legacy restorer/publisher целиком. |
| K1b: чтение и каталог | `NEW apps/web/lib/catalog/korea-generation-reader.ts`; C69 `storage.ts`, `offer-page-data.ts`, при необходимости `types.ts` | Request-pinned Korean generation; list/count/facets/brand/model/home/detail читают один snapshot. Общий каталог убирает только legacy Korea contribution после выбора нового authority и добавляет новый; исключить двойной счёт. Китайские ветки и их contract остаются прежними. Cache keys включают Korean generation, city и параметры запроса. |
| K1b: сохранённая цена и город | `NEW apps/web/lib/catalog/prepared-korea-price.ts`, `prepared-korea-detail-city.ts`; C69 `live-business-pricing.ts`, `offer-display-data.ts`, `apps/web/app/(public)/cars/offer/[id]/page.tsx`, `apps/web/components/catalog/InlineOfferParameters.tsx` | Узкая ветка для доказанно подготовленного Korean offer. Guard выдается проверенным reader и не включается одним пользовательским `market:'korea'`. Передать в клиент ту же цену/город; прежняя cookie/localStorage не переоценивает открытую карточку. Существующий China prop/поведение сохранить; явное индивидуальное действие расчёта остаётся отдельным сценарием. |
| K1b: похожие | `NEW apps/web/lib/catalog/korea-saved-recommendations.ts`; C69 `app/api/catalog/recommendations/data.ts` | Только для trusted Korean current record использовать подготовленные model/family indexes и сохранённые city prices. Existing grouping/public DTO можно использовать без live-pricing callback. Не менять японскую ветку рекомендаций и её ограничения. |
| K1c: история и осмотр | `NEW apps/web/app/api/catalog/korea-paid-report/route.ts`, `paid-report-reader.ts`; `NEW apps/web/components/catalog/PaidKoreaReportPanel.tsx`, `paid-korea-report-contract.ts`; точка подключения в указанной offer page | Выборочный перенос из H7. Новый route не импортирует AJ/service/quota/password. UI обращается к paid endpoint. Reader разрешает только опубликованный paid Korean ID и `history/inspection`, выводит lot из trusted offer, проверяет snapshot binding и controls. Смена generation во время чтения даёт контролируемое состояние changed; не смешивает карточку со свежайшим произвольным report. |

Схемы, подготовка и reader должны быть готовы совместно до первого cutover. До него текущая Korea authority остаётся действующей. После него отказ нового reader не включает legacy publisher/parser как fallback; допускается только заранее проверенный retained Korean generation.

## 4. Source, поколение и единственный указатель Кореи

**Предлагаемый namespace**, относительно настроенного REG root: `catalog/market-rebuild/v1/korea/{accepted,intent,lease}.json`; immutable data — `catalog/market-rebuild/v1/korea/runs/{runId}/{attempt}/generation/`. Это проект границы доступа, не заявление о существующих объектах или текущих IAM-правах. Ключи других рынков и общий manifest не входят в write capability.

- **Source receipt v2:** market/provider; producer SHA/run/attempt; точный query scope `{platform:'encar', endpoint:'offers', year_from:2014, for_sale:1}` и его digest; начало/завершение наблюдения; последовательность страниц, их SHA и receipt chain, terminal proof; количества. Коммерческий URL и ключ в public receipt не входят. Resume обязан сохранить тот же scope. Пауза/timeout/пустая промежуточная страница не означают конец источника.
- **Reconciliation:** `received = normalized + excluded + superseded + quarantined` для фактически определённых взаимоисключающих категорий; отдельно unique IDs и supplier deletions. Снять отсутствующий ID можно только по завершённому доказанному snapshot либо явному удалению. Пропуски технических полей не заполняются; причины исключения года/цены/контракта/дубликата/конфликта не объединяются в непрозрачный `excluded`.
- **Generation manifest:** source receipt/digest, policy digest, immutable file checksums, source observation и preparation time раздельно; engine/settings/encyclopedia/rates identity; полный список поддерживаемых городов и версия price/filter/recommendation codecs; report complete digest и точные source run/attempt/observation dependencies. Existing Encar identity `sha256('encar_direct:'+sourceOfferId).slice(0,24)` сохраняется. Ручные сведения читаются с действующими приоритетами; подготовка их не перезаписывает.
- **Publication:** сначала сохранить и проверить REG generation, затем подготовить reader files и доказать readiness именно этих байтов, после чего выполнить Korean-only CAS по ожидаемому previous pointer под действующим fenced lease. У принятого pointer есть current и проверенный rollback; pending intent не выдаётся за accepted. Обрыв после записи требует чтения фактического состояния, а не предположения «не записалось». Повтор не переключает версию второй раз; истёкший/потерянный lease не разрешает commit.
- **Одна authority:** accepted Korean pointer выбирает generation. Локальная копия pointer — проверяемый cache того же документа, не второй независимый writer. Запрос закрепляет generation/контекст на всё чтение; смена pointer не закрывает дескриптор под выполняющимся запросом. Неполный новый generation оставляет предыдущую принятую версию. Rollback меняет только Korea с CAS по реально наблюдаемому состоянию.
- **Хранение:** регистрировать source/report dependencies текущего, rollback и открытых readers до удаления. Existing report buckets допустимо ссылать без дублирования только после проверки exact observation/run/checksums; наличие `complete.json` само по себе не доказывает привязку. Old GC не должен удалить новые защищённые зависимости. Raw pages и коммерческие отчёты не попадают в GitHub artifact/public DTO.

Это data-only protocol; обычный Korean refresh не имеет capability Docker build, app deploy или записи формул. Однократная установка нового reader проходит отдельный code-release contract на successor C69.

## 5. Цены, похожие и сохранённые данные

На подготовку фиксируется один контекст курсов/движка/настроек/энциклопедии. Существующие формулы используются без изменений. Подготовить для каждого действующего города сохранённую цену и пригодность фильтрам; при неизвестной мощности `powerTo=160` не получает ложное соответствие. Источник даты мощности, полная/ДВС/пиковая/сертифицированная 30-минутная мощность остаются разными полями. Невозможность расчёта — отдельное состояние, не снятие автомобиля поставщиком. [Контракт](contract.md), [A5 mapping tests][mapping-tests].

Для рекомендаций подготовить индексы модели/семейства и допустимых кандидатов, а request связывать с последними принятыми локальными версиями нужных рынков. Чтение берёт только готовые строки и цены для выбранного города; не запускает чужую подготовку, FX или общий pricing. Для ещё не мигрировавшего соседа нужен узкий adapter его saved read model. Нет доказанно пригодной сохранённой цены — не показывать выдуманную сумму; фиксировать неполную группу. Ошибка нового фида не отменяет предыдущую принятую версию соседа. Не вводить зависимость Korean GC от удержания всех чужих поколений: копировать только разрешённую ограниченную public recommendation projection либо читать действующий accepted snapshot в рамках запроса.

Японские рекомендации используют только уже разрешённые пригодные saved/cache records с исходной датой и действующим ограничением возраста; нет записей — нет служебного AJ запроса, полного обхода или зеркала. Эти ограничения относятся к новой Korean ветке; текущие японские пользовательские сценарии сохраняются.

**Повторное использование source:** выбирать доказанно полный snapshot с matching query scope, source identity, raw checksum chain и понятным возрастом. При повторной подготовке `observedAt` остаётся прежним. Snapshot2022+ пригоден как исторический regression input, но не как доказательство полноты2014+. Исторические количества не являются нынешним объёмом или квотой. Для K1 достаточно небольших синтетических fixture с полным набором граничных случаев; большие копии источника до P0 не создавать.

## 6. Существующие тесты и обязательные добавления

Ни один тест в этой работе не запускался; ниже установлено наличие/назначение по исходникам, а не новый pass-report.

| Existing baseline | Что сохранить и чем дополнить K1 |
| --- | --- |
| A5 `tests/catalog-next-market-policy.test.mjs` | Отдельные cadence/2014 и непрерывность через месяц. Добавить parity runtime Korea policy ↔ source scope ↔ manifest, не менять соседей. |
| A5 `tests/catalog-paid-encar-intake.test.ts` | Проверки owner switches, ordered pages, create-only receipts, обрыва между page/receipt, completion-last/readback, resume без повторного HTTP. Новый `tests/catalog-next-korea-intake.test.mjs`: 2014 scope binding, отказ чужому/неполно связанному legacy snapshot, неполная пагинация не удаляет принятые ID. |
| A5 `tests/catalog-paid-encar-mapping.test.ts` | ID, KRW/cash, недостоверные числа, мощность системы/ДВС/EV и запрет выдуманной 30-минутной. Дополнить 2013/2014/2019/2021, неизвестным/будущим годом и явными dispositions. |
| A5 `tests/paid-encar-report-preparation.test.mjs` | Null/zero/claims, exact amounts, конфликт дубликатов, checksum/bucket limits, partial write, complete-last, controls и changed source. Добавить generation dependency/GC binding. |
| A5 `tests/paid-encar-saved-publication.test.ts`, `paid-korea-publication-guard.test.ts` | Producer identity и защита selected paid source. Эти тесты старой цепочки не доказывают новый pointer; дополнить отдельными запретами legacy activation после Korean cutover. |
| A5 `tests/catalog-next-china-state.test.mjs`, `catalog-next-private-generation.test.mjs`, `catalog-next-generation-read-retry.test.mjs` | Сохранить как China regression, не объявлять Korean proof. Новый `tests/catalog-next-korea-state.test.mjs`: конкурентный CAS, stolen/lost lease, stale epoch, late commit, неопределённый write, идемпотентность, rollback, чужие keys и crash между фазами. |
| C69 `tests/china-year-policy.test.ts` | Сохранить все China assertions. В этом файле есть historical assertions, что Korea2014 не проходит и Korea использует six-year minimum: обновить только эти Korean ожидания вместе с отдельным `tests/korea-year-policy.test.ts`; Europe/Georgia ожидания оставить. |
| C69 `tests/related-offer-selection.test.ts`, `korea-existing-search.test.ts` | Paid Encar eligibility, исключение retired AJ/parser, grouping/dedup и сохранение выбранных фильтров. Новый saved-recommendation test запрещает provider/FX/pricing calls, проверяет city price, ошибку соседа, смену generation и сохранённые даты. |
| H7 `tests/paid-korea-report-{reader,contract,render,recommendations}.test.ts`; `tests/browser/paid-korea-report.mjs` и fixture | Имена подтверждены Git tree H7; эти исторические test blobs не были полностью материализованы в этой offline копии, их результат не утверждается. Перед переносом прочитать точные файлы, адаптировать к новому endpoint/pointer и сохранить strict ID/report/public-field checks. Old `*-live.mjs` не запускать для K1. |
| C69 `tests/prepared-china-detail-city.test.ts`, `tests/browser/prepared-china-detail-city.mjs` | Оставить China regression. Создать самостоятельные `tests/browser/prepared-korea-journey-fixture.tsx` / `.mjs`: список → модель/город/до160 → цена → detail → history/inspection → рекомендации → Back, mobile/desktop, прежний другой город в storage, свежий FX в fake dependency и ноль его запросов. |

Новый browser результат должен связывать точный candidate SHA/tree, source/manifest/context digest, generation и city; записывать ожидаемую и видимую цену. Зелёный unit/TypeScript не заменяет этот сценарий. Не менять thresholds/nonce/source binding действующих China/Japan acceptance ради нового рынка.

## 7. Что закрывается offline, а что требует production inputs

**K1 готов к следующему этапу**, когда полный синтетический paid source2014+ проходит preparation → immutable generation → fake CAS → request-pinned reader → browser journey; проверены ошибки/rollback/privacy; любой вызов supplier/FX/общего publisher из visitor path ломает fixture; source diff ограничен описанными Korean ветками и тестами. SHA/даты принятых China/Japan inputs и ценовые контексты в isolation fixtures сохраняются. Это готовность к K2, не объявление установленной Кореи.

| Pending input | Зачем нужен перед K2 |
| --- | --- |
| Итог exact CI/release96 и реально принятый runtime/rollback | Выбрать действительное основание code successor; эта offline записка не устанавливает production статус C69. |
| Resource P0: согласованные измерения host/REG, место для staging/двух retained поколений, RAM/swap/OOM/inodes и два последовательных плановых цикла | Разрешить тяжёлую запись по фактическому запасу; не вводить произвольную квоту машин и не отменять уже принятые данные. |
| Действующие owner controls, оплаченная область Encar2014+, pagination/removal semantics, действующие лимиты и разрешение отображать купленные report fields | Подтвердить применимость source v2. Код fixed2022 и старые цифры не заменяют сведения о фактически доступном тарифе. |
| Метаданные подходящих saved snapshots, source/report checksums, реальные examples claims/zero/missing | Решить reuse либо один разрешённый свежий intake; проверить coverage без массового случайного повторения запросов. |
| Фактические Korean writer identities, pinned SHA, GitHub entry points, host cron/timers, IAM и права общего publisher | Закрыть только заменённую Korean запись после приёмки; файл, удалённый из main, не запрещает старому runner продолжать писать. Stage0 candidate list не является реестром активных writers. |
| Storage/host readiness для отдельного Korean namespace и локального reader, versioned cities/settings/FX/engine/encyclopedia inputs | Подтвердить capability boundaries, воспроизводимость расчётов и отсутствие вторых mutable authorities. Секреты/сырые host receipts в документ не вносятся. |
| Saved readers соседей и их city-price coverage | Подтвердить cross-market recommendations без нового сбора соседей. Недоступный путь описать отдельно, не обходить ограничение через live provider. |

После K2 публичной приёмки требуется реальное следующее обновление Кореи без app build, работа непрерывного двухдневного расписания, проверяемый rollback только Кореи и отказ старых корейских writers. Полное удаление общей инфраструктуры остальных рынков в K1/K2 не входит.

[policy]: https://github.com/jeep-jim/AvtoCena/blob/a5b281d3027721ded5a408922f015cb0b322bf67/scripts/catalog-next/market-policy.mjs
[intake]: https://github.com/jeep-jim/AvtoCena/blob/a5b281d3027721ded5a408922f015cb0b322bf67/scripts/catalog-paid-encar-intake.mjs
[admission]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/lib/catalog/inventory-admission.ts
[quality]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/lib/catalog/offer-quality.ts
[publisher]: https://github.com/jeep-jim/AvtoCena/blob/a5b281d3027721ded5a408922f015cb0b322bf67/scripts/catalog-publish-market.mjs
[storage]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/lib/catalog/storage.ts
[china-state]: https://github.com/jeep-jim/AvtoCena/blob/a5b281d3027721ded5a408922f015cb0b322bf67/scripts/catalog-next/china-state.mjs
[china-generation]: https://github.com/jeep-jim/AvtoCena/blob/a5b281d3027721ded5a408922f015cb0b322bf67/scripts/catalog-next/generation-storage.mjs
[retired-route]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/app/api/catalog/korea-report/route.ts
[old-reader]: https://github.com/jeep-jim/AvtoCena/blob/7f9165125edc773221da8e17a5ed39f3592db31c/apps/web/app/api/catalog/korea-report/paid-report-reader.ts
[old-route]: https://github.com/jeep-jim/AvtoCena/blob/7f9165125edc773221da8e17a5ed39f3592db31c/apps/web/app/api/catalog/korea-report/route.ts
[recommendations]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/app/api/catalog/recommendations/data.ts
[pricing]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/lib/catalog/live-business-pricing.ts
[detail]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/lib/catalog/offer-page-data.ts
[display]: https://github.com/jeep-jim/AvtoCena/blob/69b4e127f79fd0428259a26bf9f84c42ebe91ce3/apps/web/lib/catalog/offer-display-data.ts
[mapping-tests]: https://github.com/jeep-jim/AvtoCena/blob/a5b281d3027721ded5a408922f015cb0b322bf67/tests/catalog-paid-encar-mapping.test.ts
