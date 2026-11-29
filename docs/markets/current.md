# Текущий шаг

Проверено **29.11.2026, 10:52 Asia/Krasnoyarsk**. **Задача Японии не закрыта**: [release56](https://github.com/jeep-jim/AvtoCena/actions/runs/46220252738) не принят, выполнен подтверждённый откат. [Полный отчёт: привязки, первичные файлы, контрольные суммы и границы выводов](../operations/2026-11-29-japan-release56-power-http500.json).

## Состояние сайта

- Последняя принятая версия — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**. После terminal56 браузер показал этот SHA и неизменный calculation digest **4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90**; интервал наблюдения 10:43:14–10:43:55. HTTP status этим DOM-наблюдением не установлен.
- Кандидат **69c8c5769575c29099de7e38dbee3339fc829290**, tree **5779e673d245c715d7b3418fdaa3952f08b778c5**, активирован для проверки, но не принят. Controller **4a6ea21ada18b940da86bb656f00881434e8c75b**, marker **00576ead2c7e4374ac1b4eb588152f5741a221e9**.
- Terminal56: `rolled_back`, `published=false`, `completed=false`, `recovered=true`, `retentionPreserved=true`, `leaseReleased=true`. Точный образ кандидата удалён с подтверждённым witness; принятые данные сохранены.

## Что установила живая проверка

1. Health-before: HTTP200, точный runtime69 и прежний calculation digest.
2. Обычная выдача: HTTP200, **24 свежие полные записи**, `hasMore=true`. Same-response receipt подтверждает новое чтение поставщика; тёплый повтор возвращает те же24 и исходную дату без нового supplier attempt.
3. `power_api`: HTTP503; в том же ответе сохранён receipt с `supplierAttempted=true`, `stage=supplier`, `reason=http_500` и HTTP500 поставщика. Тело пустое (`inspectedBytes=0`, `stop=complete`, `truncated=false`). Все classification flags=false **не устанавливают и не исключают причину ошибки**.
4. Saved `stats-list-1` и `stats-latest` содержат одну запись: SQL SHA256 **370583a38a159da91cca2bf1e2838e39e61a255483f960b60f144ec51e1f7265**, **2850 байт**, окно **03:41:51.682–03:41:51.833Z**. Hash совпадает с same-response queryHash; окно внутри power request. Остальные saved slots к нему не относятся.
5. **21 091 мс** — всё обращение к API сайта. Saved интервал **151 мс** начинается до `deps.reserve` и завершается после HTTP inspection: это не чистое время AJ fetch или SQL execution. Причина supplier500 не установлена.
6. Последующие UI/count/directory/A4/FINISH/crossover/detail/pagination проверки не достигнуты. Их false-флаги не означают отдельных наблюдавшихся поломок.

## Код и доказательства

[Exact CI103](https://github.com/jeep-jim/AvtoCena/actions/runs/46219616303): **2083/2083 controller**, **884/884 native**, **87 native файлов**; обязательные шаги5–17 и проверки типов web/engine успешны. `compatibilityPatchApplied=false`, `runtimeRestored=true`. Контролируемые browser fixtures не заменяют live acceptance.

Runtime69 повторяет один завершившийся строго распознанный GET/HEAD timeout только у обязательных `assertEnabled`/`password` reads. Все owner checks сохранены; source fetch, quota/reserve/CAS, общий `data.ts` не менялись. Каждая callback operation имеет собственные внутренние лимиты; общий прежний deadline не обещается. **34/34** адресных и **84/84** связанных теста: [доказательства](../operations/2026-11-29-japan-critical-read-recovery.json). Фактическое использование повтора в56 не установлено.

Сохранён fix1cde для самостоятельно воспроизведённого риска сложности token-regexp. Exact/ID/STEP/anomaly-ветки, bounded SQL и локальная проверка сохранены: [138 адресных тестов и 705888 сравнений](../operations/2026-11-29-japan-bounded-subsequence-comparison.json). Это не установленная причина supplier500; запрос56 после изменения снова получил500.

Параллельный runtime0585 с изменённым `data.ts` не выбран: CI102 остановился до host contact; отдельно воспроизведён запрет protected pricing path. Его профиль/тесты сохранены при additive согласовании4a6; защита не ослаблена.

## Следующий шаг

Готовится **новая фиксированная inspection одного owned saved slot56**: обязательное совпадение SHA/2850байт/времени/типа запроса, без истории, обращения к AJ/host, записей или публикации приложения. Изменившаяся запись даёт явный mismatch. Inspection ещё не запускалась. Выпуск не повторяется без конкретного исправления.

После полного accepted/published=true/live report проверить дополнительно: «Кроссовер» (`suv`) без мощности24→48; обе FINISH JPY сортировки без мощности через24/25; выбор города и бензина через UI; numbered page2; изменение/возврат hp и Back/scroll. «Внедорожник» — отдельный `offroad`. Обязательная автоматическая приёмка сохраняет SUV+160/Новокузнецк24→48, actual source count, полный справочник/A4, K→U, расчёт/город и home/general/related видимость.

## Постоянные границы

AJ — только main/stats, год>=2008, реальные посетители и ограниченный кэш запросов; полного dump/зеркала/массового обхода нет. Историческое654060 не подставляется. Source count отделён от загруженных24/48 и точного локального отбора. Неизвестная мощность остаётся после известных подходящих автомобилей с честной подписью. Реальные IP, owner/access, quota/cooldown, исходные даты и bounded size fallback сохранены; HTTP500 не разрешает дополнительный обход.

Принятые данные Китая сохраняются через accepted/CAS, вместе с daily controller, pricing **64c6338e0db23c8999096bceefbf113c0136fe15**, формулами, энциклопедией и ручными значениями. Время — наблюдение, не veto. Требования: [Япония](japan.md), [общий контракт](contract.md), [условия поставщика](japan-aj-supplier-contract-2026-11-28.md).
