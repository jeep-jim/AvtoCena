# Текущий шаг

Checkpoint: **29.11.2026, 11:34, Asia/Krasnoyarsk**. **Япония ещё не принята, задача не закрыта.** Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [release38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). Кандидат **8772304a6a59f9bda499cfe96317521fb6b4f126** прошёл точный CI105, но release57 остановился до установки. Подготовлена узкая правка controller для bucket ACL; её полный локальный прогон прошёл2132/2132, точного удалённого CI для неё ещё нет.

## Последний выпуск57

[Run46223988148](https://github.com/jeep-jim/AvtoCena/actions/runs/46223988148), job **141224786097**, attempt1, marker **165248819f65d3cbcf7721a042667e996f2554ce**, tree **564220ed843bf6ec4fcfed5759163fb828cd87ca** — прямой child approved controller **c31a0e44c7be21523ce109d3e89d0d51f7db3628**. Изменён только обычный marker. [Первичные файлы, hashes и независимая сверка18/18](../operations/2026-11-29-japan-release57-bucket-acl-timeout.json).

- Шаги5–19 успешны: exact source, браузерные fixtures, сборка и roundtrip нового image. Шаг20 пропущен по штатной ветке. Image **sha256:c67858700d099a8dc47129c35e4fdfd95d295ee60a65ed65522bc329b7010334** связан с877/tree1174; protected pricing и профили53/154 сохранены.
- Шаг21 завершился failure. В **04:23:50.683Z / 11:23:50.683** записано `china_state_storage_transport`: **GET / bucket / acl / headers / attempts2 / TIME_LIMIT**. Подтверждён финальный таймаут; причина первой попытки отдельно не сохранена.
- По точному порядку вызовов `assertPrivateBucket()` выполняется до создания state/report и захвата lease. В журнале нет staging/activation/browser events, live browser report отсутствует. Это остановка до установки; runtime877 и его SQL в этом выпуске ещё не проверены на живом источнике.
- Cycle содержит только `failed`, `completed=false`, `published=false` и typed storage failure. Полей `leaseReleased`, `retentionPreserved`, `recovered` нет; их значения и rollback не утверждаются. Сохранённые более ранние LIST/COUNT с `saved_outer_request_metadata_only` не объясняют ACL failure.

## Подготовленная правка controller

База **26f8325774bd6b9776caa0200927dd8dfbdc77f2**, tree **41322599b3e95aa4b6b5528d6cb769c306077b6f**. Все параллельные reconstruction/docs файлы сохранены. [Изменение, замороженные bytes и тестовые доказательства](../operations/2026-11-29-japan-bucket-acl-read-budget.json).

В production меняются только selector повторов и комментарий в `scripts/catalog-next/china-state.mjs`. **Только bucket ACL GET**, при явно включённом transient recovery, получает уже существующие максимум3 попытки: `15000 + 250 + 15000 + 250 + 14500 = 45000ms`. Учитываются обе формы target: внутренний `null` и публичный `bucket`. Бюджет45s относится к одному ACL GET; обязательный последующий bucket policy сохраняет собственный прежний бюджет.

Default без recovery остаётся одной попыткой до30s. Accepted/intent ACL и bucket policy остаются с двумя попытками; PUT, CAS, owner/ACL/policy validation, новые подписи и lease expiry не меняются. Дополнительных source pins не требуется; исторические pins/аудиты не переписываются. Runtime877, его53/pricing154 lists, source/encyclopedia/pricing bindings и все условия приёмки прежние.

Локально: новый meaningful RED на неизменённой26f production дал1/1 ожидаемый отказ; тот же GREEN —1/1. Весь state suite **74/74**, fail/cancelled/skipped0; независимый review PASS. Третья попытка даёт ограниченную возможность восстановления, но не гарантирует доступ к storage. **Полный controller pack —2132/2132**, fail/cancelled/skipped/todo0; frozen baselines PASS. Начальные две import-ошибки локального sparse checkout устранены восстановлением записанных JSON из того жеHEAD, без изменения проверяемого кода; первичный неуспешный журнал сохранён в audit.

## Японский runtime и CI

Runtime **8772304a6a59f9bda499cfe96317521fb6b4f126**, tree **1174d73692d067a5ab2e552e2cc509120730e4b1**, parent69c. В трёх внутренних REGEXP поле явно приводится к CHAR CHARACTER SET utf8mb4, ASCII pattern получает `_utf8mb4`. Обратная проекция трёх пар обёрток и двух строк комментария восстанавливает весь исходный модуль69c побайтно. [Замороженный source audit](../operations/2026-11-29-japan-regexp-text-operands.json).

Типы учитываются до выбора compiler mode; дополнительные48 form-encoded байт на пару могут выбрать существующий более широкий режим. Предел6000, явный overflow, per-mode patterns, PW/year, ручной приоритет, body/owner правила, K→U, FINISH и cursor epoch сохранены. SQLite проверки не доказывают совместимость AJ/MySQL.

[CI105](https://github.com/jeep-jim/AvtoCena/actions/runs/46223404285), exact controller c31, завершён success в **04:13:17Z**: все обязательные шаги5–17, **2098/2098 controller**, **888/888 native в87 файлах**, все failure/skip counters0; web+engine types и pagination fixtures успешны. Native exact877/tree1174, `compatibilityPatchApplied=false`, `runtimeRestored=true`. [Первичные привязки CI105](../operations/2026-11-29-japan-ci105.json). Этот CI подтверждает прежний controller c31, не новую ACL-правку.

## Предыдущая ошибка источника56

[Release56](https://github.com/jeep-jim/AvtoCena/actions/runs/46220252738) получил свежие24 plain-карточки и затем same-response `power_api`503 с supplier500/пустым телом. Причина supplier500 не установлена. [Основной отчёт](../operations/2026-11-29-japan-release56-power-http500.json), [независимая сверка](../operations/2026-11-29-japan-release56-empty-http500.json).

После несовпадения saved slot в первой inspection отдельная уже завершённая [reconstruction46224687927](https://github.com/jeep-jim/AvtoCena/actions/runs/46224687927) на exact26f восстановила **точные SQL bytes**69c: hash **370583a38a159da91cca2bf1e2838e39e61a255483f960b60f144ec51e1f7265**,2850B. В ней3 untyped REGEXP: ID32B, MODEL_NAME1282B и25B; CAST отсутствует. Первичный report5789B, SHA256 **6893c2531242d3448d2c44af6f847d2f27bf6f4e14d494eb26fe2cdbbf6b98e1**. Реконструкция не устанавливает engine/column types, серверный SQL dialect или причину500. Historical inputs/original URL не аттестованы;4092B относится только к синтетическому URL. Новый probe для этой правки не запускался.

## Следующий шаг и завершение

1. Опубликовать полностью проверенную локально ACL-правку с текущим main и дождаться точного обязательного CI. При изменении main сначала согласовать новые bytes.
2. Один новый штатный release с runtime877 и актуальным accepted Китая. Нужны terminal `accepted/published=true`, полный связанный live Japan report и сохранение данных/расчётов соседей. Старый marker57 не перезапускать.
3. Подтвердить свежий независимый source upper bound, полный справочник, A4≤160 continuation с фактическими размерами страниц, FINISH JPY обоих направлений внутри K→U и SUV+160/Новокузнецк24→48 без дублей/перестановки первых24. Не выдавать fixture transition за наблюдение unknown на сайте.
4. После acceptance обычным браузером проверить исходную ссылку, «Кроссовер» без мощности24→48, обе FINISH сортировки без мощности через24/25, city→petrol→checkbox→page2→detail, числовую мощность и Back/scroll. Временные изменения поля не сохранять как глобальные ручные значения.

## Постоянные границы

AJ — main/stats, год>=2008, реальные посетители и ограниченный кэш точного запроса: свежесть30мин, разрешённый stale<7дней с исходной датой. Dump/зеркала/массового обхода нет. Историческое654060 не подставляется; source upper bound отделён от показанных24/48 и admitted census. Известные подходящие мощности идут перед помеченными неизвестными. Исключаются trucks/buses/machinery/доказаннаяGVW>3500; minivans/light vans не исключаются только по VAN или N1.

Owner/access, quota/cooldown, bounded recovery, source dates, принятые данные Китая и daily controller сохраняются. Pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, формулы, энциклопедия и ручные значения неизменны. Время — наблюдение, не veto; доступность, свежесть и требуемая каждым сценарием полнота остаются условиями приёмки. Требования: [Япония](japan.md), [общий контракт](contract.md), [условия поставщика](japan-aj-supplier-contract-2026-11-28.md).
