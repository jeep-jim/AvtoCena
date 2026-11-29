# Текущий шаг

Checkpoint: **30.11.2026, 00:54, Asia/Krasnoyarsk**. Основа этого обновления — main **c077f8e59b1c6f2d91eb821d0e34170fa21d1a18**. **Япония ещё не принята.** [Выпуск 62](https://github.com/jeep-jim/AvtoCena/actions/runs/46284942532) откатился на обязательном сценарии SUV≤160. [Первичный отчёт](../operations/2026-11-29-japan-reg-release62.json).

## Что уже исправлено и проверено

Проверявшийся runtime **e4a435f81adbc80c685850be587fd684e1082372**, tree **785121def629bbde740971e047afd83495f1340e**. Controller **c3332e3b301d10661abbd22539e3021f9f83370e**, marker **51150e62440f08c0ecdd1498f983858fb0c6d985**. Его [CI](https://github.com/jeep-jim/AvtoCena/actions/runs/46284313022) прошёл: 2195 controller и 925 native tests, обязательные browser fixtures. Эти результаты не являются CI или приёмкой следующего кандидата R3.

Переполнение power predicate устранено: на сохранённых входах полный запрос занимает 4958 form-encoded bytes при лимите 6000; live power API вернул 24 машины, `partial:false`, `selectionIncomplete:false`, `sourceScopeComplete:true`. [Доказательство](../operations/2026-11-29-japan-power-plan-recovery.json).

REG-передача проверена выпуском 62: staging/readback 22,817 с, получение и проверка сервером 10,165 с, цикл временного объекта с очисткой 47,469 с. Передано 255685127 байт; проверки compressed/raw checksum и Docker identity прошли. Остальные четыре малых файла передавались прежним SSH. Временный REG object удалён по связанным владельцу, nonce и hash.

Live прошли проверки свежести, power API, desktop/mobile UI, 24→48 без дублей, справочника, COUNT source candidates, Audi A4≤160 continuation, обеих source-price сортировок, petrol+power+city, мощности и совпадения цены списка/детали в Новокузнецке, combined filters, related cards и vehicle policy. Обязательный SUV≤160 не прошёл.

**Фотографии — отдельное наблюдение.** Защищённый browser run запрещает image redirects: его 663 image requests и 663 blocked redirects не доказывают загрузку фотографий; скриншоты содержат broken-image placeholders. В обычном браузере **30.11.2026 в 00:35:45.122, Asia/Krasnoyarsk** после прокрутки проверены **24/24** основных фото: `complete:true`, `naturalWidth:320`, `naturalHeight:240`; картинки видимы на снимке. Свежий health связывает это наблюдение с сохранённым **5b1**, город Москва. Оно не принимает R3; после accepted release проверку нужно повторить.

## Текущий блокер и точная граница диагностики

SUV first page вернула 0 карточек после восьми свежих LIST-страниц и cursor `sourcePage:9`. В R2 при неподтверждённом `BODY_TYPE` снимается ограничивающий body predicate; локальный matcher продолжает требовать доказанный кузов. Нельзя объявлять неизвестный кузов SUV или отбрасывать source-only SUV вне локальных модельных фактов.

[Повтор admission по сохранённым данным](https://github.com/jeep-jim/AvtoCena/actions/runs/46290709489), marker **7b4c1fd105fb14b4169c3df3b310cba1c9312f49**, завершился: шесть фиксированных object GET, supplier/host calls и storage writes — 0. Report SHA256 **effa1b6d078c3440567d4421cb33c6d6abc6d9d8289c20305c27fea8f257a191**. Exact power LIST содержит 24 строки с исходным `observedAt:2026-11-29T16:53:29.144Z`; `BODY_TYPE` отсутствует, заполненный `sourceBody` — 0.

Шесть строк совпали с модельно-годовыми body cohorts, но actual R2 admission оставил **все 24 кузова unknown, SUV — 0** на каждой проверенной стадии. В отдельной диагностике matcher у этих шести строк найдено 43 SUV facts, но совместимого SUV-набора кандидатов нет. Совпадение cohort не устанавливает технические характеристики. Public safety и pricing не воспроизводились; использована синтетическая единичная ставка только для классификации. Plain cache observation уже изменилось и не подтверждает первоначальную plain-страницу. Полный исторический снимок входов и весь каталог этой проверкой не аттестованы. Дополнительная [диагностика всех annual variants](https://github.com/jeep-jim/AvtoCena/actions/runs/46291520818) завершилась; её результат ещё оценивается и не считается принятым исправлением.

Кандидат **R3 a1f502f4194bb1595dfb340cc1034694f0de44fd**, tree **8e3bcf65128e1255ee802ab8b8d61f75c5199bd2**, сохранён изолированно; он не выбран serving plan и не опубликован на приложение. Он меняет только default ordering: известные body candidates раньше, тот же полный WHERE и общий хвост. Локально: 99 одинаковых тестов RED→GREEN, отдельно одна проверка overflow, web types прошли. Это не доказывает достаточность такого порядка для живой SUV-выдачи. Следующий шаг — отдельная проверка бюджета R3 на четырёх фиксированных сохранённых входах; уже выполненные шесть GET admission не повторяются.

## Плановое обновление сохранённых карточек

Пакет из четырёх controller-файлов подготовлен, проверен локально **31/31** и независимо просмотрен; **живая активация и подтверждение обновлённой записи ещё не выполнены**. Изменение приложения или его сборка для этого не нужны: используется существующий публичный detail redirect с настоящим текущим IP робота, без forwarded headers, новых ID, LIST-обхода или зеркала.

Расписание проверяет существующие валидные stats details: новый sweep не чаще раза в UTC-сутки, незавершённая очередь возобновляется ежечасно. Обычное обновление — возраст **≥6 суток и <7 суток**; запись ≥7 суток отмечается как пропущенная, её дата не омолаживается. Лимиты относятся к партии и сохраняемому прогрессу, не к размеру каталога. Backlog и неполнота отражаются явно; гарантированное обновление всего каталога раз в неделю этим не заявляется.

Порядок: controller commit и его CI → отдельный exact-parent proof marker с максимум одним существующим detail возрастом ≥30 минут и <7 суток → проверка более нового `observedAt` того же ID в сохранённой записи. HTTP 308 сам по себе не является успехом. Proof уже инициализирует checkpoint для расписания; normal marker нужен только для немедленного обычного sweep. Это обновление может вызывать штатный AJ read и запись detail cache; оно не read-only. LIST/COUNT и справочники остаются прежними.

## Сохранённое состояние и Китай

Выпуск 62: `status:rolled_back`, `published:false`, `recovered:true`, `retentionPreserved:true`, `leaseReleased:true`. Exact failed image удалён, `uncertainty:false`. Обычное браузерное наблюдение выше относится к retained 5b1.

[China daily 46238032535](https://github.com/jeep-jim/AvtoCena/actions/runs/46238032535) принял `gen_china_46238032535_1` до отмены GitHub во время очистки. [Фикс d62c3f1](https://github.com/jeep-jim/AvtoCena/commit/d62c3f13520e7fd83fca066af36a218db1a48c3e) сохраняет очередь очистки после acceptance и ограничивает not_due catchup. Повторный полный сбор не требуется; завершение остатка очистки пока не наблюдено.

Daily выбирает reviewed plan по `accepted.current.runtimeSha` и сохраняет imageId/runtime при обновлении данных. При следующем изменении codePlan необходимо сохранить принятый runtime в reviewed serving plans. Shared concurrency, lease/CAS и rollback сохраняются.

## Границы завершения

После доказанного исправления SUV нужен тот же полный набор live gates, accepted application report и bound browser report, затем независимые health и обычный пользовательский путь с реально загруженными фото. Плановый refresh подтверждается отдельно сохранённой свежестью и состоянием очереди.

COUNT относится к source candidates; FINISH не является глобальной сортировкой конечной цены доставки. AJ — только main/stats Японии, год≥2008, реальный IP, без дампа/зеркала и обхода квот. Энциклопедия, ручные сведения, формулы, CRM, IDs и соседние рынки сохраняются. Request cache свежий 30 минут, stale fallback строго <7 дней; hourly compaction не освежает характеристики. [Контракт](contract.md), [Япония](japan.md).
