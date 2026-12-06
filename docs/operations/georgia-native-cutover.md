# Грузия: подготовка, первое переключение и штатный цикл

Это последовательность исполнения проверенного контроллера, а не подтверждение публикации. Фактические результаты и следующий шаг находятся в [текущем статусе](../markets/current.md). Источники — MyAuto и AutoPapa; допуск — все автомобили с 2015 года без квоты; штатный интервал — 48 истекших часов от `sourceObservedAt` принятого источника.

## Очереди и полномочия

| Операция | Workflow | Постоянная очередь | Разрешённые изменения |
| --- | --- | --- | --- |
| Полный источник | `catalog-next-georgia-complete-source.yml` | `catalog-next-georgia-source` | Неизменяемые raw/receipt/collection только своего run/attempt |
| Подготовка | `catalog-next-georgia-preparation.yml` | `catalog-next-georgia-preparation` | Неизменяемое поколение и полный частный контекст расчёта |
| Публикация / finalize | `catalog-next-georgia-cycle.yml` | `catalog-next-georgia-state` | Рыночная lease/CAS, intent, проверенный указатель Грузии, accepted |
| Очистка | `catalog-next-georgia-retention.yml` | `catalog-next-georgia-state` | Только подтверждённые непривязанные поколения по accepted witness и live reader pins |

У state workflow `cancel-in-progress: false`, `queue: max`; сохраняются durable lease/CAS и блокировки host. Изменение имени очереди само по себе не разрешает обход выполняющегося writer. Перед первым переключением повторно проверить отсутствие старых выполняющихся или ожидающих публикаций Грузии. Общие очереди соседних рынков и global storage freeze не изменяются.

До native staging явный выбор Грузии запрещён в legacy publishers: основной, raw, single/batch/stable recovery, fresh, source-scale и фиксированный atomic replacement. Проверка относится к выбранным целям, а не к сохранённым строкам соседних рынков. Она безусловна и не зависит от чтения ещё отсутствующего `accepted`; это исключает гонку первого переключения. Существующие опубликованные данные при этом не удаляются.

## Точные привязки

Служебные поля `approvedSourceSha` и `owner.revision` различаются при marker push. Первое — проверенный родительский controller commit; второе — фактический `GITHUB_SHA` запуска, то есть marker commit. Для workflow_dispatch фактический main HEAD совпадает с явно указанным `controller_sha`. Run, attempt и revision всегда копируются из фактического результата, не из предыдущего запуска.

| Назначение | SHA | Git tree |
| --- | --- | --- |
| Расчётный runtime | `1d5bb7455c162a65bf06e1b20f392122badfad66` | `7cd6380a11f4daf812974b06b44cc3aa0cb81248` |
| Georgia C2 reader | `3e2d8e229d694b1401f845298f48cc191de256ba` | `80a9cc9b36b08b807c181dcc6b2a614303888045` |

Существующий Green runtime для первого staging — `d09cf6625293b59ac41e3ba26617ad638d77ad6c`. Его фактически принятый image ID требуется отдельно. Не подставлять image по предположению и не заменять расчётный runtime на serving runtime.

## 1. Полный источник → частная подготовка

Проверить успешный отчёт полного источника: `completed`, `captureComplete` и `marketCoverageComplete`; оба providers имеют `captured_complete` и подтверждённое завершение пагинации. Копировать `sourceReference` без изменения в `georgia-preparation-plan.json.bootstrapSource`:

```text
identity: {runId, attempt, revision}
collectionSha256, sourceObservedAt, sourceCount
providerReferences: [{sourceId, identity, sourceRoot, collectionSha256}, ...]
```

Порядок provider references: `autopapa_georgia_open`, затем `myauto_georgia_list`. Каждый root принадлежит фактическому source owner и источнику. План подготовки сохраняет `minimumYear: 2015`, `intervalHours: 48`, точные runtime/tree и encyclopedia binding.

После отдельного проверенного controller commit создать только marker `.github/market-runs/catalog-next-georgia-preparation.json`. Его схема приведена ниже; значение в угловых скобках намеренно не является валидным SHA:

```json
{
  "version": 1,
  "operation": "prepare-georgia-saved-generation-v1",
  "approvedSourceSha": "<EXACT_REVIEWED_PARENT_SHA>"
}
```

Marker commit должен иметь единственного родителя `approvedSourceSha` и менять только marker. Native job `prepare`, attempt 1 сначала проверяет invocation, затем отдельно получает точный расчётный runtime; storage credentials передаются только шагу подготовки. Успешный результат возвращает приватный архив и `reference`; источник повторно не собирается, официальный FX фиксируется один раз.

## 2. Архив подготовки → dormant staging

Копировать реальный `reference` подготовки в `georgia-cycle-plan.json.bootstrapReference`:

```text
generationId, manifestSha256, owner, pricingAsOf, receiptSha256, runtimeSha
sourceObservedAt, sourceReceiptSha256, sourceRoot
```

`owner` относится к запуску подготовки; `sourceRoot` и `sourceReceiptSha256` — к первоначальному полному источнику. `runtimeSha` в reference — расчётный 1d5b; serving runtime плана — C2 3e2d.

После отдельного controller commit вызвать `.github/market-runs/catalog-next-georgia-cycle.json` той же трёхполевой схемы, с `operation: "cycle-georgia-saved-catalog-v1"`. При принятом Green runtime цикл восстанавливает точный частный архив и устанавливает проверенный указатель Грузии для будущего reader. Ожидаемое промежуточное состояние — `prepared_for_code_release`; оно ещё не означает native acceptance Грузии. Повторного источника или FX в bootstrap нет.

## 3. C2 code release

Привязать реальный принятый Green image ID в `GEORGIA_LOCAL_RETAINED_IMAGE` JS-профиля и соответствующей Python-константе host. Проверенный `georgia-code-serving-plan.json` перенести в активный `china-code-serving-plan.json`. Поля market/pricing/source принятого Китая в общем code publisher намеренны: их не заменяют полями грузинских данных. Georgia generation и knowledge receipt проверяются отдельно.

Вызвать существующий code-release marker `.github/market-runs/catalog-next-china-photo-release.json` с `operation: "activate-china-photo-code"` и точным проверенным родителем. Требуются неизменённый C2 projection, контролируемые browser fixtures, сохранность принятых соседних указателей, совпадение полного knowledge receipt и функциональная проверка реальной грузинской выдачи. Предложенный план или собранный образ не равны принятому выпуску.

## 4. Finalize и последующие обновления

После приёмки C2 выполнить cycle workflow_dispatch с `controller_sha` равным точному текущему main HEAD и `action: finalize`. Альтернатива — marker-only push с `operation: "finalize-georgia-saved-catalog-v1"`. Finalize проверяет существующее поколение/указатель и завершает native `accepted`; source requests и FX requests равны нулю, checkout расчётного runtime не нужен. Успешные состояния — `accepted` или `already_accepted`.

Часовой schedule — только пробуждение: внутри контроллера действуют 48 истекших часов от принятого источника, а не календарная дата и не час запуска. До первого bootstrap он возвращает `awaiting_initial_publication`. Если C2 уже принят, scheduled cycle может завершить ранее подготовленный intent; явный finalize остаётся идемпотентным.

В due cycle полный источник собирает тот же sealed worker рядом с REG. Его compiled cycle profile привязан к фактическому native invocation и приватной идентичности уже занятой Georgia lease. Перед каждым source GET и изменением worker заново проверяет private ACL, канонический lease body, owner/epoch/nonce, действующий срок и owner controls. Worker может только читать фиксированный ключ lease; heartbeat, renewal, CAS и публикация остаются у runner. Каждый одноразовый ACK заново проверяет invocation/планы и отсутствие latched heartbeat failure; он не заменяет текущую проверку lease. Полная runner authority проверяется перед и после сбора. Lease nonce не попадает в manifest пакета, progress, отчёты или логи.

Retention получает успешный native workflow_run, периодический wake или exact-controller dispatch. Только совпадение имени/пути workflow, attempt 1, main и repository identity допускает follower. Cleanup не получает источник, не запрашивает FX, не строит приложение и не удаляет текущий/rollback или pinned generation. Отчёты workflow содержат только ограниченные агрегаты и SHA256, без raw, credentials или private context.
