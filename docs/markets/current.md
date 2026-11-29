# Текущий шаг

Checkpoint: **30.11.2026, 00:43, Asia/Krasnoyarsk**. **Япония ещё не принята.** [Выпуск62](https://github.com/jeep-jim/AvtoCena/actions/runs/46284942532) откатился на единственном оставшемся сценарии SUV≤160. [Первичный отчёт](../operations/2026-11-29-japan-reg-release62.json).

## Что уже исправлено и проверено

Runtime **e4a435f81adbc80c685850be587fd684e1082372**, tree **785121def629bbde740971e047afd83495f1340e**. Controller **c3332e3b301d10661abbd22539e3021f9f83370e**, marker **51150e62440f08c0ecdd1498f983858fb0c6d985**. [Точный CI](https://github.com/jeep-jim/AvtoCena/actions/runs/46284313022) прошёл:2195 controller и925 native tests, все обязательные browser fixtures.

Переполнение power predicate устранено: на сохранённых входах полный запрос4958байт≤6000; live power API вернул24 машины, partial:false, selectionIncomplete:false, sourceScopeComplete:true. [Доказательство исходного исправления](../operations/2026-11-29-japan-power-plan-recovery.json).

REG передача проверена живым выпуском: staging/readback22,817с, получение и проверка сервером10,165с, весь цикл временного объекта с очисткой47,469с. Передано255685127 байт; compressed/raw checksum и Docker identity прошли. Прежняя SSH передача занимала46мин23,794с. Остальные4 малых файла передаются прежним SSH. Временный REG object удалён точно по его владельцу/nonce/hash.

Live прошли: свежесть, power API, desktop/mobile,24→48 без дублей, полный справочник, COUNT source candidates, AudiA4≤160 continuation, обе source-price сортировки, petrol+power+city, мощность и совпадение цены списка/детали в Новокузнецке, combined filters, related cards, vehicle policy и фотографии. Единственный непрошедший обязательный сценарий — SUV≤160.

## Текущий блокер

SUV first page вернула0 карточек после8 свежих LIST страниц и cursor sourcePage9. За60с ожидания DOM остался прежним. Это завершённый ограниченный ответ, а не доказанный общий5минутный timeout. Generic power query hash5ecccf08… совпал с запросом без кузова. В actual runtime body branch снимается при неподтверждённом BODY_TYPE в exact saved source fields. Нельзя убирать эту защиту без сохранения source-only SUV за пределами локальных модельных фактов.

[Проверка6 сохранённых объектов](https://github.com/jeep-jim/AvtoCena/actions/runs/46288584743) прошла безAJ/host/write calls: exact K page24/observed16:53:29 содержит31fieldnames, BODY_TYPE отсутствует, sourceBody0. Body facts:1290cohorts/451keys,22 source models/93 model-years. Из первых24 строк6 совпадают поbody/power model-year; это кандидаты, а не доказанныеSUV. Plain observation уже изменилось и не аттестует первоначальный lookup. [Actual admission replay](https://github.com/jeep-jim/AvtoCena/actions/runs/46290709489) подтвердил: все24 строки допущены, но body неизвестен на всех7 этапах. У6 SUV-кандидатов нет совместимого SUV-донорa: engineCc конфликтует во всех6, donor chassis отсутствует, топливо известно только у1. Ни canonical chassis, ни ранний factory fuel, ни допустимый PW-anchor результата не меняют. Проверяется единогласие кузова по ВСЕМ annual variants, включая отсутствующие доказательства; совпадение cohort само по себе не является доказаннымSUV и не разрешает менять мощность/формулы. Следующий выпуск обязан пройти тот же полный набор live gates.

## Сохранённое состояние и Китай

Выпуск62: status:rolled_back, published:false, recovered:true, retentionPreserved:true, leaseReleased:true. Exact failed image удалён, uncertainty:false. Независимый health30.11 в00:04:54 подтвердилHTTP200/runtime5b1/calculation465438… .

[China daily46238032535](https://github.com/jeep-jim/AvtoCena/actions/runs/46238032535) принялgen_china_46238032535_1 до отмены GitHub во время очистки. [Фиксd62c3f1](https://github.com/jeep-jim/AvtoCena/commit/d62c3f13520e7fd83fca066af36a218db1a48c3e) сохраняет очередь очистки после acceptance и ограничивает not_due catchup. Повторный полный сбор не требуется. Завершение остатка очистки пока не наблюдено.

Daily выбирает reviewed plan по accepted.current.runtimeSha и сохраняет imageId/runtime при обновлении данных; pricing64c не становится serving image. При будущем изменении codePlan сначала сохранить принятый runtime в reviewed serving plans: иначе daily безопасно откажется, но приложение не откатит. Общая concurrency, lease/CAS и rollback сохранены.

## Границы завершения

Нужен accepted application report + полный bound browser report, затем независимый public health и пользовательский путь. COUNT относится к source candidates; FINISH не является глобальной сортировкой конечной цены доставки. Тайминги наблюдаются и не заменяют функциональную приёмку.

AJ только main/stats Японии, год≥2008, реальный IP, без дампа/зеркала и обхода квот. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние рынки сохраняются. Свежесть30мин, stale fallback строго<7дней. Hourly compaction не обновляет автомобили; установленный weekly AJ сбор не подтверждён. [Контракт](contract.md), [Япония](japan.md).
