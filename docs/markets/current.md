# Текущий шаг

Checkpoint: **29.11.2026, 04:52, Asia/Krasnoyarsk**. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**, [выпуск №38](https://github.com/jeep-jim/AvtoCena/actions/runs/46137713595). [Выпуск №48](https://github.com/jeep-jim/AvtoCena/actions/runs/46190924851) подтверждённо откатился. Следующий кандидат **ba3517da5d0597548d130fb8c399dc735b5c2aae** опубликован в review-ветке для контролируемой проверки новой грамматики; локальные проверки завершены, CI и live-приёмка ещё не получены.

## Подтверждённый результат №48

- [CI90](https://github.com/jeep-jim/AvtoCena/actions/runs/46190419135), controller **c7df0d846ee778c34369b1d3daeba3e6dcf2f286**: **1967/1967 controller, 802/802 native в 85 файлах**, web/engine typecheck и обязательные browser gates прошли. Marker **07875c436c54092c17665a8863075c2c425c22ba** изменил только разрешение выпуска этого controller.
- Runtime **f85ee958cd086a55c63c4f9c2df4e1c407dea3d6** не принят. Terminal **29.11, 04:38:46.728**: `rolled_back`, `completed=false`, `published=false`; `recovered`, `retentionPreserved`, `leaseReleased` — true. Image48 **3060d83c…** удалён по точному terminal witness; retained 5b1 сохранён.
- `power_api` вернул **HTTP503**. Прикреплённый LIST receipt содержит `http_500`; сохранённые `stats-list-1` и `stats-latest` дублируют одну запись с тем же SQL SHA256 **b8a19c352f8ec26350c42539eefe9bab27b5ae808e1024b0eba5340a4bf4e281**, **2481 байт**, HTTP500 за **169 ms** внутри окна receipt. У saved records нет requestId; связь установлена по hash, виду, странице, размеру страницы, причине и вложенным временам.
- HTTP body diagnostic: `inspectedBytes=0`, `stop=complete`, `truncated=false`. Причина HTTP500 не установлена; отсутствие текста не доказывает SQL-, parser-, access- или иную причину. Descriptor и fallback неизвестны: ответ503 не содержит `sourceSelectionDiagnostic`.
- Три других saved count/LIST2/LIST3 slots имеют иные hashes и предшествуют power request; им не приписывается эта ошибка. Поздние UI/price/count/A4/crossover проверки не выполнялись, скриншотов — 0. Это отдельное наблюдение HTTP503, а не результат HTTP200/partial11 из №47.
- Browser report: **6553 байта**, SHA256 **7ce2ccc63de7bc1c78c36edcbeac5bd6e6a16a883d0623d83e0056221ef6d4a0**. Offline broad/no-descriptor, empty K/U и остальные скомпилированные примеры не совпали с b8a19c; точный production descriptor не восстановлен. Новых health/AJ/host запросов для этой подготовки не выполнялось.

- Уже завершённая [read-only диагностика46193112386](https://github.com/jeep-jim/AvtoCena/actions/runs/46193112386) остановилась на `sql_binding_mismatch`: ожидались b8a19c/2481 байт, сохранённый слот содержал 57d46c/3581 байт. Целевая структура не извлечена. В этой подготовке прочитан только готовый артефакт существовавшего запуска; повтор не выполнялся.

## Следующий кандидат

- Remote runtime **ba3517da5d0597548d130fb8c399dc735b5c2aae**, tree **63fe8ffcf1288b2393ef7ebfcb7a45ff54c935af**, ветка `fix/japan-unified-local-selection-20261129`; tree совпадает с проверенным local **88f069f5741c0395af0e7600bf8ebf478d822c78**. Сохранены обе истории f85ee958 и 9fadc341; local88 добавляет validation после объединения c7a38bc.
- Основной путь мощности и кузова строит полный набор нормализованных локальных кандидатов перед source LIMIT. Завершённый справочник из f85 сохраняется только как ограниченный fallback, если проверенный локальный descriptor не помещается в прежний URI reserve. Поля исходного запроса проверяются до metadata и до разрешения fallback.
- **89/89 адресных тестов validation-поправки, независимый review и web/engine typecheck точного tree 63fe8 — PASS**. Native точного remote ba351: **828/828 в 85 файлах, 0 fail/skip**, без compatibility patch, runtime восстановлен. Полный controller pack после rebase на e900 — **1967/1967 PASS, 0 fail/skip**, frozen baselines — PASS; параллельные изменения диагностического helper, его теста и marker сохранены. CI и live-приёмка — pending. Старые результаты parent c7a38 не переносятся на этот кандидат.
- Назначение следующего выпуска — контролируемая live-проверка новой грамматики. Исправление причины HTTP500 не доказано. Продолжение возможно только после обязательных проверок точного remote SHA, CI, отдельного marker и штатного reconciliation.

## Сохранённые условия

- Лимиты **8 чтений**, **24 карточки**, exact scope **44/152 пути**, K→U, аукционная сортировка, город, свежесть, source count, полный справочник, A4, кроссоверы, подгрузка 24→48, карточка и расчёт сохраняются. Время записывается как наблюдение; acceptance, lease/CAS и возврат не ослаблены.
- Китай сохраняет generation **gen_china_46077223993_1**, manifest **bdc53a25146a9a181c84c3b7fde2d3576ede0147b9e4cc70a4ad0788e1e022b7**, pricing64c633 и calculation **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**. Формулы и принятые данные не меняются; полный обход AJ и зеркало не добавлены.

[Доказательства №48 и подготовка кандидата](../operations/2026-11-29-japan-release48-unified-selection.json). [История №47](../operations/2026-11-29-japan-source-selection-recovery.json). [Постоянные правила Японии](japan.md).
