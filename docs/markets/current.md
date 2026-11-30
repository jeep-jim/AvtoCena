# Текущий шаг

**30.11.2026, 23:40:01 Asia/Krasnoyarsk — требование владельца «только число у счётчика» опубликовано и принято в выпуске 79.**

[Выпуск 79](https://github.com/jeep-jim/AvtoCena/actions/runs/46458108680) завершён `success`; aggregate подтверждает `accepted`, `completed=true`, `published=true`. После завершения обычный браузер прочитал `/api/health`: `ok=true`, runtime **d203af11272e75009a5e8bed3baae5bbb89502a9**. [Полные факты, SHA-256 и границы проверки](../operations/2026-11-30-strict-numeric-counters.json).

## Видимое поведение

- У счётчиков главной, каталога, рынков дилера и фильтров остался числовой формат. Убраны «По последним данным», даты, слова ожидания/неизвестного значения и дополнительная строка счётчика в мобильных фильтрах.
- Пригодное свежее, исходное или сохранённое значение показывается числом; настоящий подтверждённый ноль — `0`. При отсутствии пригодного числа слот пустой с существующей точкой состояния. Число загруженных карточек не выдаётся за общий итог.
- Исходные observedAt, proof/query identity, точность и freshness сохранены в метаданных. Другой фильтр не заимствует общий итог. Тексты обычных элементов управления не удалялись.

## Действующий production

- Marker **d29fd91e561107b3f49fdacc4bb7e75c0da06e4c**, проверенный controller **f86a89752738ad32b7ade39e3c765ae6388e4754**.
- Runtime **d203af11272e75009a5e8bed3baae5bbb89502a9**, tree **32c53007789fc8c684d585c037c9d830a5d332a2**.
- Image **sha256:09a2712389370bfd1afae7456cf24b31fa313ee1d206203532d64fc5157ac822**.
- Сохранённый возврат: runtime **eddcd5564093a8982bf07e935167db91a887d5d1**, image **sha256:abb4b54d222a6894f4644c0de09c683f39b7a6b032251111fa2156e6dcc4f3cb**. `retentionPreserved=true`, `leaseReleased=true`.
- China generation **gen_china_46238032535_1**, manifest **c531279bb1425dbaf0c60fa69ffc2275cc4009d663a6288a7ce418ca6f36fba8**, pricing runtime **64c6338e0db23c8999096bceefbf113c0136fe15** сохранены. Aggregate сообщает нулевые sourceRequests, generationRestores, priceCalculations, generationWrites, encyclopediaWrites, otherMarketWrites и deletions; это счётчики операций выпуска, не заявление об отсутствии запросов браузера.

## Проверки

- [CI 156](https://github.com/jeep-jim/AvtoCena/actions/runs/46455082477): 2449 controller tests passed / 0 failed / 31 historical skipped; 1038 native runtime tests passed / 0 failed / 0 skipped. Обязательные браузерные сценарии прошли.
- Проверены реальные PNG из exact-runtime fixtures: [Япония 1440 px](../operations/evidence/2026-11-30-ci156-1440-japan-rail-stale-639014.png), [Япония 390 px](../operations/evidence/2026-11-30-ci156-390-japan-rail-stale-639014.png), [мобильный фильтр](../operations/evidence/2026-11-30-ci156-counter-stale-639014-light.png). Сохранённое `639 014` отображается без слов, даты и второй строки. Это контролируемые fixtures, не снимки живого поставщика.
- CI 155 остановился на старом требовании непустой подписи для неизвестного счётчика. Исправлен только verifier нового точного профиля; runtime d203af не менялся. CI 156 подтвердил исправление, включая продолжение выдачи.
- Выпуск 79 подтвердил strict numeric flag и все шесть наследуемых live proofs: source count, A4 ≤160, source-price order, RUB, crossover ≤160 и catalog UI. Фактические выбранные запросы — Новокузнецк; продолжение 24→48 прошло без дублей. Значение источника `579` — верхняя граница кандидатов, не точный admitted census.
- ZIP artifact **15400456755**, **16990171 bytes**, SHA-256 **dd7ae7e532c7fc94addccd185d7c3f1a16f588029a341a6459766e5605f7429d** проверены. Aggregate и точный Japan report связаны с terminal log; SHA-256 Japan report не подменён combined browser hash. Последний независимо не перепроверен без обоих исходных файлов.
- Photo counters этого live run: 0 decoded / 48 placeholders; это диагностика, не гарантия загрузки всех фотографий. Время измерялось без отдельного speed threshold. Полная работа по Японии этим исправлением не объявляется завершённой.

## Сохранённое ограничение источника

До выпуска 79 обычный браузер на Audi A4 / Уссурийск / engineTo1500 / totalRub получал сохранённые карточки и supplier `visitor_restricted`; одно разрешённое обычное повторение также отказало. COUNT оставался неизвестным. После 79 этот запрос повторно не выполнялся; успешные проверки других выбранных запросов не доказывают снятие отказа. 24 карточки не являются общим итогом. [Исторический отчёт](../operations/2026-11-30-release78-ordinary-browser.json).

Отдельное прежнее наблюдение Audi A4 / Новокузнецк / yearFrom2023: 18 сохранённых машин при countOnly HTTP503. Оно также не превращается в точный total и не объявляется заново проверенным.

AJ — только Japan main/stats, год ≥2008, реальные IP, без дампа/зеркала/массового обхода; отказы не удаляют сохранённые машины. Энциклопедия, CRM, ручные значения и принятые состояния соседей сохраняются. [Контракт](contract.md), [Япония](japan.md).

Задача числовых подписей закрыта. Отдельные проблемы доступа источника, фото, cached-detail cron, China daily15 и cache compaction не объявляются решёнными этим выпуском; автоматических повторов блокированного запроса нет.
