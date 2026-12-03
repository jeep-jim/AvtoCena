# Корея: подготовка следующего рынка

Дата: 03.12.2026, Asia/Krasnoyarsk. Статус: **первичная инвентаризация исходников завершена; новая система Кореи не установлена**.

## Основание и проверенные версии

- Поручение владельца: выполнить согласованный порядок завершения Китая/Японии и параллельно подготовить Корею.
- Текущий `main`, проверенный через native GitHub: `0ed5fa0f807aa1771dcc11b4950768dcd724a0fc`.
- Последний принятый runtime из отчёта основной задачи: `1b7b6e655026b840f0ed9e1947c60bfd8218c9b4` (выпуск 94). Исходники приложения ниже отдельно проверены по этому commit. `main` содержит controller и не равен установленному приложению.
- Подготовленный японский successor `9171d1b33d5ba543c2ee81b9bd83761a0ef9649a` выпускается основной задачей. Изменения Кореи должны начинаться от фактически принятого successor после этого выпуска, а не от старого приложения в `main`.
- Старые локальные checkout прочитаны только для нахождения Git-объектов: `16cda44276a4bdfa34e808974e0663f38c88c579`, `3109d4fec023920317af145a6df9c540457649e4`, `acb22a72d352e3fad98f96e99f1d54601a218b65`. Их рабочие файлы не изменялись; их HEAD не является доказательством текущего production.

Правила: [Корея](https://github.com/jeep-jim/AvtoCena/blob/0ed5fa0f807aa1771dcc11b4950768dcd724a0fc/docs/markets/korea.md), [общий контракт](https://github.com/jeep-jim/AvtoCena/blob/0ed5fa0f807aa1771dcc11b4950768dcd724a0fc/docs/markets/contract.md), [план миграции](https://github.com/jeep-jim/AvtoCena/blob/0ed5fa0f807aa1771dcc11b4950768dcd724a0fc/docs/markets/migration-plan.md).

## Краткий вывод

Корейский оплаченный intake уже имеет сохранение полного источника, проверяемую цепочку страниц и подготовку страховых/осмотровых документов. Перенос не начинается с пустого места. Однако действующий workflow-source всё ещё запрашивает только **2022+**, его publisher переключает общий manifest под общей блокировкой, а установленное приложение не содержит ранее подготовленного reader/UI оплаченной страховой истории. Этого недостаточно для выполнения нового контракта **2014+, независимый рынок, сохранённые цены, история и похожие предложения**.

Ни один из выводов этого документа не устанавливает сегодняшнее количество корейских автомобилей или полноту текущего фида. Запросов к Auto API, Encar, AJ или production в рамках этой инвентаризации не было.

## Что уже есть и что требуется изменить

| Область | Проверенный исходник | Вывод и следующий шаг |
| --- | --- | --- |
| Целевые годы и период | `scripts/catalog-next/market-policy.mjs` на 0ed5: `minimumYear:2014`, `intervalDays:2`; `docs/markets/korea.md` | Политика уже выражена правильно. Подключить её к действительному intake, admission и reader; одна запись в policy поведение не меняет. |
| Запрос оплаченного источника | `scripts/catalog-paid-encar-intake.mjs`, `paidEncarRequest()` на 0ed5 | Жёсткое `{year_from:2022,for_sale:1}`. Исправить область запроса для нового корейского цикла на утверждённый 2014 год и явно связать эту область с manifest/receipt. |
| Admission publisher | `apps/web/lib/catalog/inventory-admission.ts`, `offer-quality.ts` на 0ed5 | Для Korea/Europe введён общий `FIXED_MARKET_MIN_MODEL_YEAR=2022`; дополнительно есть скользящая граница. Нужна отдельная политика Кореи, без изменения Европы. |
| Admission установленного reader | Те же два файла на 1b7 | Неяпонские/некитайские записи проходят правило последних шести лет. В 2026 это не допускает весь диапазон 2014+. Исправление только запроса поставщику не восстановит этот диапазон на сайте. |
| Полнота источника | `collectPaidEncarSnapshot()`, `paidEncarSavedPageVerifier()` | Есть неизменяемые страницы, последовательность `next_page`, цепочка SHA256, итоговый `complete.json`, сверка количества и возобновление. Сохранить эти гарантии; завершение по лимиту времени не считать полным источником. |
| Нормализация и идентичность | `scripts/catalog-restore-encar-snapshot.mjs`, `scripts/lib/paid-encar-offer.mjs` | Проверяются `inner_id`, валюта и положительная cash-price, исключаются неподходящие контракты/статусы/дубликаты; есть разделение общей мощности, мощности ДВС и пиковой электрической мощности. Сохранить ID и ручные сведения. |
| Причины исключений | `catalog-restore-encar-snapshot.mjs` | Основной проход суммирует несколько причин в одном `excluded`. Новому отчёту нужен разбор по явным причинам, а также отдельные неизвестные/конфликтные характеристики. |
| История/осмотр: подготовка | `scripts/catalog-prepare-paid-encar-reports.mjs` | Уже сохраняет `history`, `inspection`, `diagnosis` в неизменяемые buckets с checksum и последним complete-маркером. Есть разделение claims / zero / missing в проверке покрытия. Наличие кода не доказывает готовность текущих production buckets. |
| История/осмотр: установленный UI | 1b7: `apps/web/app/api/catalog/korea-report/route.ts` | Endpoint намеренно возвращает 410 `source_retired` для снятого AJ Korea. Поиск в apps/packages/services 1b7 не обнаружил reader `paid-encar-reports` и paid-history UI. Новый оплаченный путь следует подключить отдельно от AJ. |
| Ранее подготовленная история | commit `7f9165125edc773221da8e17a5ed39f3592db31c` | Есть `paid-report-reader.ts`, `PaidKoreaReportPanel.tsx`, `paid-korea-report-contract.ts` и тесты. Это материал для аккуратного переноса в новый runtime, а не готовый к запуску старый релиз. |
| Похожие предложения | 1b7: `DeferredOfferRecommendations.tsx`, `api/catalog/recommendations/data.ts`, `related-offer-selection.ts` | Общий UI и отбор уже есть. Корея допускается по paid-Encar provenance. Реальная полнота её рекомендаций сегодня не проверялась. |
| Источник рекомендаций | 1b7: `api/catalog/recommendations/data.ts` | Cross-market Japan вызывает `readAjesResolvedPublic`, цены идут через `applyActiveBusinessPricingBatch`. Для нового корейского пути требуются рекомендации по разрешённым сохранённым данным и сохранённым ценам; не добавлять новый сбор соседнего рынка при открытии карточки. Принятые сценарии Японии сохранить. |
| Цены | 1b7: `live-business-pricing.ts` | Защита замороженной цены явно есть у China-local offers; обычные Korea offers проходят `attachCurrentCurrencyRate`/business pricing. Новому reader нужен собственный контракт подготовленного снимка по городам, исключающий неявное изменение цены при открытии. |
| Публикация | 0ed5: `catalog-publish-market.mjs`, `storage.ts` | Используются общая `catalog/import-lock.json`, `catalog/manifest.json`, `catalog/previous-manifest.json`, загрузка сохранённых соседей и общие производные. Эта цепочка не соответствует требованию собственного указателя/блокировки нового рынка. |

Основные ссылки: [intake](https://github.com/jeep-jim/AvtoCena/blob/0ed5fa0f807aa1771dcc11b4950768dcd724a0fc/scripts/catalog-paid-encar-intake.mjs), [restore](https://github.com/jeep-jim/AvtoCena/blob/0ed5fa0f807aa1771dcc11b4950768dcd724a0fc/scripts/catalog-restore-encar-snapshot.mjs), [подготовка отчётов](https://github.com/jeep-jim/AvtoCena/blob/0ed5fa0f807aa1771dcc11b4950768dcd724a0fc/scripts/catalog-prepare-paid-encar-reports.mjs), [установленный admission](https://github.com/jeep-jim/AvtoCena/blob/1b7b6e655026b840f0ed9e1947c60bfd8218c9b4/apps/web/lib/catalog/inventory-admission.ts), [установленные рекомендации](https://github.com/jeep-jim/AvtoCena/blob/1b7b6e655026b840f0ed9e1947c60bfd8218c9b4/apps/web/app/api/catalog/recommendations/data.ts), [ранее подготовленный reader истории](https://github.com/jeep-jim/AvtoCena/blob/7f9165125edc773221da8e17a5ed39f3592db31c/apps/web/app/api/catalog/korea-report/paid-report-reader.ts).

## Подтверждённые цепочки записи в исходниках

Таблица перечисляет найденные пути и условия в source. Она **не подтверждает**, что каждый workflow включён в GitHub или что его защитные условия сейчас позволяют запись. Реальные host timers, cron, внешние runners и текущие полномочия требуют отдельного чтения перед переключением Кореи.

| Вход | Триггер в 0ed5 | Цепочка и область записи | Действие при замене |
| --- | --- | --- | --- |
| `.github/workflows/catalog-refresh-korea.yml` | Ежедневная проверка в 00:00 UTC+7; dispatch; push marker `korea-refresh.json` | `catalog-paid-encar-refresh.yml`: cadence/owner switches → paid intake → restore/reports → общий `catalog-market-refresh.yml` → publisher → `reg-daily-retention.yml` | Сохранить до приёмки нового пути. Затем убрать право старого пути менять Korea pointer и отключить его расписание/marker/dispatch с проверяемым отказом. |
| `catalog-paid-encar-refresh.yml` | `workflow_call` | REG raw pages + receipts; reports; артефакт подготовки; вызов общего publisher | Отделить переиспользуемые проверенные функции получения от старого writer. Не делать старый workflow fallback. |
| `prepare-paid-encar-intake.yml` | `korea-restore.json`; завершение `Verify paid Encar inventory`; dispatch | Восстанавливает выбранный snapshot, готовит историю, архивирует intake; содержит узкое историческое условие включения источника | Новая подготовка сохраняет выключатели. Старое историческое исключение не переносить в новый контракт. |
| `publish-prepared-encar.yml` | Успех `Prepare completed Encar snapshot for Korea publication` на main | Автоматический follower в `catalog-market-refresh.yml` для Korea | Убрать возможность обхода нового cutover через завершение старой подготовки. |
| `retry-prepared-encar.yml` | Push | Повторная передача подготовленного Encar в общий worker | Закрыть как старый writer при приёмке замены. |
| `encar-source-refresh.yml` | Dispatch; push workflow/marker | Старый `encar_direct` intake и `catalog-publish-market.mjs`; содержит прежний предел 100000 | Не использовать как новый оплаченный intake или fallback. Возможность записи сейчас ограничивается отдельными guards, её нужно проверить по фактическому источнику/правам. |
| `catalog-v2-korea.yml` | Dispatch; marker `.github/market-runs/korea` | `catalog-v3-market-10k-reusable.yml` | Устранить корейскую запись старого reusable после приёмки. Название 10k не является допустимой целевой квотой. |
| `catalog-v3-sequential-queue.yml`, `catalog-v4-all-markets-30k.yml` | Dispatch и/или push, в зависимости от файла | Несколько вызовов общего reusable, включая Korea | Убрать только корейскую ветку; соседи остаются до своей замены. |
| `catalog-weekly-six-markets.yml` | Только manual в 0ed5 | Цикл Korea/UAE/Europe/Georgia через общий publisher | Не удалять целиком. После cutover запретить запись Korea и сохранить действующие пути соседей. |
| `catalog-five-market-full-rebuild.yml`, `catalog-six-market-quality-rebuild.yml`, `catalog-republish-active-markets.yml`, `catalog-republish-market-artifacts.yml`, `catalog-restore-verified-generation.yml`, `publish-saved-six-market-*.yml`, `catalog-live-recovery-*.yml` | Legacy manual/push | Дополнительные общие публикации/восстановления; требуются точная классификация областей и транзитивные guards | Рассматривать как кандидаты реестра, а не удалять по имени. Проверить, могут ли они выбирать/переписывать Korea на текущем и закреплённом source. |
| `repair-paid-encar-technical.yml` | Dispatch; отдельный review/apply режим | Закреплённый source `7052907fb11d58ff919be11a43747d43df01b41e`; repair через старую публикацию | Сохранить историческое доказательство; не переносить право записи автоматически на новое поколение. |
| `release-paid-korea-history.yml`, `release-paid-encar.yml`, `release-minimal-paid-encar.yml`, `regcloud-resume-korea-release.yml`, `release-prepared-feed-delivery.yml` | Исторические push/dispatch/workflow_run | Закреплённые runtime и старые release guards; могут устанавливать приложение/готовить цены | Нельзя запускать для установки нового рынка без нового точного source/release контракта. Установленный runtime и Китай/Японию не откатывать на старые версии. |

`assertPaidKoreaPublicationSource()` в `scripts/lib/paid-korea-publication-guard.mjs` уже блокирует замену выбранного paid-Encar источника неподходящим входом при текущих настройках. Это полезная защита, но она не является доказательством отключения всех старых pinned writers или независимости нового рынка.

Первичная машинная выборка `workflow-korea-candidates.json` включает **164 workflow с упоминанием Korea/Encar**, в том числе read-only диагностики и ложноположительные упоминания соседнего рынка. Это не число работающих writers. Для финального реестра требуется пройти reusable-вызовы и область каждого скрипта. Имеющийся `market-writer-inventory.mjs` прямо ограничивает своё доказательство source-аудитом; его regex `on:` также не распознаёт quoted `'on':` в ряде старых workflow. Финальную инвентаризацию нельзя основывать только на этом regex.

## Хранилище и идентичность

- Источник уже хранится в собственном REG object storage: относительные корни `catalog/intake-staging/encar/{run}/{attempt}/pages/`, `page-receipts/`, `start.json`, `complete.json`.
- Документы: `catalog/paid-encar-reports/v1/{observedAtMs}/{history|inspection}/{prefix}.json` плюс `complete.json`. История должна соответствовать ID и исходной дате **этой** опубликованной карточки, а не последнему произвольному backfill.
- Идентичность Encar сохраняется через `sourceOfferId` и существующий hash от `encar_direct:<id>`. Открытие истории не должно принимать произвольный storage key или коммерческий URL от браузера.
- Для нового поколения нужен отдельный Korea namespace и указатель, отдельные lease/CAS, неизменяемые подробности, подготовленные цены/индексы, история, provenance и версия возврата. Точную схему следует определить до записи; этот документ её не выдаёт за установленную.
- Китайские storage/activation helpers в `catalog-next` жёстко связаны с China keys и source authority. Нельзя превращать их в произвольный market writer простым расширением допустимых строк. Переиспользовать чистые проверенные примитивы и добавить отдельный корейский контракт, сохранив полномочия Китая.

## Первый этап реализации

### K0. Завершить реестр и заморозить исходную точку

1. Сохранить эту инвентаризацию рядом с коротким статусом задач после текущего японского выпуска.
2. По действующему runtime и controller подтвердить сохранённый Korea generation, schema/provenance, наличие сырого snapshot и coverage reports без нового сбора. Сохранить агрегированные числа и hashes без коммерческих payload.
3. Прочитать состояние релевантных workflow/host timers/cron и полномочия старых путей. Для каждого указать writes/target/source SHA/guard/способ отключения.
4. Закончить ресурсную проверку из общего плана до тяжёлой загрузки; подготовка исходников Кореи может идти параллельно завершению Китая/Японии.

### K1. Подготовить новый корейский контракт и fixture до production-запроса

1. Единая Korea-only year policy 2014+ на intake/admission/reader/filter; отдельный учёт неизвестного года и исключений.
2. Зафиксировать schema полного оплаченного source: область запроса, идентичность источника, даты, receipts страниц, завершающий признак, dedup/conflict и семантику удалений.
3. Построить отдельное неизменяемое поколение, city-price/filter indexes, собственный pointer и lease/CAS. Обычное обновление не вызывает Docker/app build.
4. Перенести и адаптировать существующий paid-history reader/UI из 7f916 в актуальный runtime. Использовать разрешённые public поля; missing не превращать в zero; сохранить checksums, binding карточки/наблюдения, выключатели и права доступа. Старый AJ reader не возвращать.
5. Подключить к корейским рекомендациям сохранённые предложения/цены. Протестировать изоляцию ошибок соседнего рынка и отсутствие нового source collection при открытии карточки.

### K2. Проверить кандидат, затем собирать/активировать

1. Сначала полный offline путь на точном candidate: каталог → марка/модель/город → цена → карточка → история/осмотр → похожие → Back, desktop и mobile. Обязательно ранее выбранный другой город.
2. После готовности reader, ресурсов и проверок — один разрешённый полный paid intake 2014+ либо повторное применение доказанно подходящего сохранённого snapshot. Снимок только 2022+ не доказывает полноту 2014+.
3. Подготовить данные и один снимок курсов/движка/настроек/энциклопедии, проверить арифметику причин и полноту, установить совместимый reader и переключить только Korea.
4. Независимо принять публичный путь Кореи, сохранить принятую China/Japan identity и значения без нового сбора соседей.
5. Закрыть только старые корейские writers, доказать невозможность повторной записи, проверить очередное data-only обновление по расписанию, откат только Korea и отдельную уборку.

## Проверки, которые дают существенное доказательство

| Область | Сценарии |
| --- | --- |
| Годы | 2013 исключён, 2014 включён; 2019/2021 не теряются из-за старого правила 6 лет/2022; неизвестный и будущий год явно разобраны; правила других рынков неизменны. |
| Полнота/удаления | Последняя страница, пустой промежуточный ответ, повтор/пропуск страницы, оборванный intake, конфликт raw revision, явное удаление; неполнота сохраняет прежнее принятое поколение. |
| Идентичность | Старый публичный ID, избранное/подборка и ручные сведения переживают обновление; чужой lot/report не раскрывается. |
| Страховка | Реальные доступные examples claims / zero / missing, суммы в KRW, расходы по событиям, дата отчёта, осмотр/диагностика; повреждённый/чужой bucket и смена generation во время чтения отклоняются. |
| Цены | Список/деталь/рекомендация совпадают для одного города; открытие/Back не запрашивает новый курс; смена snapshot применяется только следующим принятым Korea generation. |
| Параметры | До 160 л.с., разные типы силовых установок, раздельная мощность ДВС/электромотора/системы; отсутствие мощности/сертифицированной 30-минутной мощности не заполняется догадкой. |
| Рекомендации | Другие машины той же модели, разнообразные предложения Korea, доступные локальные соседи; недоступность одного источника не убирает прежние принятые предложения. |
| Изоляция | Две конкурентные Korea попытки, lost lease, повтор переключения, другой рынок параллельно, рестарт reader; China/Japan pointers и ценовые контексты не меняются. |
| Эксплуатация | Настоящий следующий запуск через двое суток по непрерывному календарному правилу, без app build; безопасный rollback; cleanup сохраняет текущий и rollback, не блокирует уже принятую публикацию. |

## Границы выполненной подготовки

- Выполнено чтение native main ref, Git-объектов, workflow и исходников; сохранены точные локальные снимки и первичный перечень кандидатов.
- Не выполнены запросы к поставщикам, чтение production object storage/host, authenticated UI, запуск/отмена workflow, GitHub writes, переключение или удаление данных.
- Текущие объёмы, свежесть, включённость всех workflow и полнота stored reports не установлены этим документом.
- Ни один старый release workflow или pinned candidate из инвентаризации не является разрешением повторно его запускать.
