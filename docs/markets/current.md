# Текущий этап — Европа, Грузия и Зелёный угол

**Контрольная точка: 06.12.2026 14:29:48, Asia/Krasnoyarsk.** База — main `729a1259f62107bad909eeddd6e97c56029d2e58`. Статусы привязаны к наблюдениям ниже.

Поручение владельца — довести собственные парсеры трёх рынков до результата на сайте. [Европа](europe.md): только mobile.de, с 2015 года, 48 часов; [Грузия](georgia.md): MyAuto/AutoPapa, с 2015 года, 48 часов; [Зелёный угол](green.md): Akebono, все годы, 72 часа. Квоты количества нет. ОАЭ уже приняты. Порядок установок: Green → Georgia; отказ Европы не блокирует их.

## Принятые рынки и сохранность

- [ОАЭ приняты владельцем 05.12](uae-accepted-2026-12-05.md): первая версия — 28 597 автомобилей, `gen_uae_47459875082_1`, runtime `1d5bb745…`. Все годы, Auto API/DubiCars, 48 часов; [обычный цикл](../operations/2026-12-05-uae-cadence3.json) подтвердил `not_due`. Будущий полный сбор этим не доказан.
- [Китай и Япония](china-japan-accepted-2026-12-01.md), [Корея](korea-accepted-2026-12-05.md) сохраняют принятый путь. AJ — только Япония, без полной выгрузки/зеркала; Auto API — Китай, Корея, ОАЭ.
- [Общий контракт](contract.md): сохранять ID, энциклопедию, редакцию, формулы/настройки, админку, CRM и доступы. Источник сначала сохраняется в REG; цены/индексы готовятся в одном закрытом контексте. Обычный цикл не пересобирает приложение. Ошибка/неполный источник не снимает автомобили и не меняет исходные даты.
- До принятия замены сохраняются текущая версия и проверенный rollback; переключение только своего рынка с lease/CAS. GC учитывает все ссылки. Старые writers не служат fallback. Проверки кода, подготовки, публикации и сайта различаются; измеренная скорость соседей не отменяет корректный целевой выпуск ([приёмка](../operations/performance-contract.md)).

## Зелёный угол — подготовлен, ещё не принят

- Сохранены **524 автомобиля / 11 страниц**, источник от **05.12 21:47:58**. Подготовлено `gen_green_47547575888_1`, все 524 строки допущены, цены для 33 городов; [источник](../operations/2026-12-05-green-source1.json), [подготовка6](../operations/2026-12-05-green-preparation6.json). Старая metadata 48h не заменяет действующие **72h**.
- Reader B4 `d09cf6625293b59ac41e3ba26617ad638d77ad6c` ещё не принят. [CODE110](../operations/2026-12-06-green-code110.json) остановился в controlled wrapper до build/host publish. Точная причина старого wrapper failure не установлена.
- Исправлены завершение loopback handlers и ожидание URL после одного Back. Predicate origin/path/preparedCut сохранён; ожидание ≤20s в общем бюджете 240s, лимиты 256 site / 32 API, без дополнительного перехода. Локальные flow **15/15**, controller **8/8** и независимый review прошли. [Back evidence](../operations/2026-12-06-green-back-completion.json); исторический CI298 не доказывает установленную причину сбоя.
- Интегрированный [CI301 / 47623007546](https://github.com/jeep-jim/AvtoCena/actions/runs/47623007546) на main729a выполняется. Controlled проверки не являются production acceptance.
- Следующий шаг: успешный CI301 → новый CODE111 → фактическая приёмка exact B4/image → явный finalize сохранённого поколения → сайт и штатный цикл 72h. [Guard](../operations/2026-12-06-parser-bootstrap-finalization-guard.json) запрещает ранний initial acceptance по временно видимому runtime; [проверенный scheduled цикл](../operations/2026-12-06-green-scheduled-prepublication.json) лишь `prepared_for_code_release`. Выпуски не перекрывать.

## Грузия — AutoPapa собирается, новая версия не опубликована

- [Source3 / 47616667691](https://github.com/jeep-jim/AvtoCena/actions/runs/47616667691/job/145978243174), owner `42fe569d…`, на контрольную точку выполняет collection/replay step 7. Это новый проход с первой страницы; итоговые sourceCount/pageCount и полный архив ещё не подтверждены. [Привязка запуска](../operations/2026-12-06-georgia-autopapa-source3.json). Второй параллельный сбор не нужен.
- Дефект отклонения попытки 4 исправлен в JS/Python. Только точный queue503 AutoPapa получает до 5 попыток с паузами 30/90/300/600s; generic остаётся 3, 401/403/challenge не повторяются. Профиль согласован через transport/READY и full/scheduled capture; [доказательства](../operations/2026-12-06-georgia-autopapa-transport-correction.json).
- MyAuto на проверенной странице 6 ответил 401/окном входа; обход не добавлен ([auth evidence](../operations/2026-12-06-georgia-myauto-auth-contract.json)). [Baseline inspector](../operations/2026-12-06-georgia-retained-baseline.json) завершён **06.12 13:36:22**: опубликованная Грузия 1 123 строки, **MyAuto 0**, внутреннего MyAuto резерва нет. Это доказанный `published_provider_empty`, а не ошибка чтения; providerObservedAt=`null`.
- Разрешённая v2 assembly объединяет полный свежий AutoPapa с точно проверенным опубликованным MyAuto baseline: здесь он добавляет 0 строк. Честные признаки: `assemblyComplete=true`, `captureComplete=false`, `marketCoverageComplete=false`; свежими являются только AutoPapa и его даты. Отсутствие/ошибка baseline не превращается в пустой источник. Старый v1 всё ещё требует оба полных источника; [границы схемы](../operations/2026-12-06-georgia-provider-preserving-review.json).
- [GC исправлен](../operations/2026-12-06-georgia-source-dependency-gc.json): authenticated SOURCE защищает вложенные provider roots всех живых ссылок, включая cached plans; каждый ожидавший pending read заново проверяет authority. Локально 383 Georgia / 38 Green PASS; [native cycle29](https://github.com/jeep-jim/AvtoCena/actions/runs/47623007520) на main729a SUCCESS. Общий CI301 ещё выполняется; production deletion/activation этим не подтверждены.
- C3 `3c36a41ff595721ec504f72f0c1c41ee76f382af` подготовлен, **не установлен** ([точная цепочка](../operations/2026-12-06-georgia-serving-chain-correction.json)). Далее: полный проверенный Source3 → v2 assembly → private preparation/bootstrap → принятый Green B4/image как rollback → C3 release/finalize → проверка сайта и 48h цикла. Retained ID/даты/цена продавца сохраняются, итог РФ читается из заранее подготовленных городских цен.

## Европа — источник 403, исторический архив проверен

- [Один штатный запрос mobile.de](../operations/2026-12-06-europe-source-observation5.json) **06.12 13:14:46** получил HTTP403 до разбора, полный ответ 2018 байт; повторов, смены IP/headers/auth и публикации не было. Это отказ конкретному запросу, не доказательство блокировки всех маршрутов или причины отказа.
- [Native inspector 47621356147](../operations/2026-12-06-europe-saved-source-inspection-evidence.json) **06.12 14:17:22** проверил весь Nov17 archive: 291 файл / 1154 частей / 2 406 326 914 decoded bytes, **mobile.de 30 742 + AutoScout 3 602**. Хеши/размеры совпали, producer pin ready; сохранены исходные даты **17.11.2026**, завершение 08:21:09.549. Запросов источникам/FX/host и записей состояния — 0.
- Это исторические байты, не свежая Европа и не доказанная полнота 2015+. Приёмки Nov17 публикации нет; `legacyRestoreAuthorized=false`. Checkpoint принятой generation65 отсутствует дважды; её данные не прочитаны и не названы пустыми. Требование свежего собственного mobile.de сохраняется; архив и AutoScout не подставляются вместо нового результата.
- [Последняя публичная проверка](../operations/2026-12-06-europe-saved-source-and-current-reader.json) **06.12 13:44:21**: total 2880, `gen_1795428982165_8c56770d`; совпадают с принятым AutoScout-only run91. Строки заново не перечислялись. Новые source 2015+, независимые generation/reader/publisher и 48h цикл Европы пока не приняты.

## Причины и ближайший результат

[Аудит переезда](../operations/2026-12-06-parser-migration-audit.md) не установил общей причины трёх отказов. Mobile.de работал 17 ноября уже с REG; его позднейший 403, MyAuto 401 и наши ошибки transport/browser различаются. Ближайшие подтверждения — итог CI301/Source3, затем приёмка Green и Georgia на сайте; Европа остаётся отдельной незавершённой задачей по [правилам рынка](europe.md).
