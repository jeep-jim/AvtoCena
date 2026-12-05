# mobile.de: отказ прежнему сборщику и обращение в поддержку

**Уточнения владельца 05.12:** прежний способ работал без официального API-доступа; требуется найденный неофициальный парсер и **новые объявления**, без ноябрьского архива. История и код подтверждают прямой consumer SRP/VIP без mobile.de логина, ключа и cookies. Ниже сохранено исследование официального варианта, но он **не выбран для реализации**. [Последний неизменённый запрос](2026-12-05-europe-adapter-request-observation4-evidence.json) получил отказ 403. Обращение поставщику не отправлялось.

## Обращение о нынешнем 403

Официальные страницы проверены 05.12.2026: [Impressum](https://www.mobile.de/service/imprint) указывает **service@team.mobile.de** для клиентских обращений; доступна [контактная форма](https://www.mobile.de/service/contactForm/). Это контакт поддержки, а не подтверждение разрешения на сбор или восстановления доступа.

**Готовый черновик, не отправлен.** Он запрашивает объяснение отказа и возможность восстановления автоматического получения; не создаёт аккаунт и не заказывает услугу.

**To:** service@team.mobile.de

**Subject:** AvtoCena — consumer search request now receives HTTP 403; access clarification

> Hello mobile.de support,
>
> We operate AvtoCena (avtocena.com), a vehicle catalogue. Our existing collector used GET requests to `https://www.mobile.de/consumer/api/search/srp` from Node.js in GitHub Actions, without a mobile.de login, API key or cookies. We would like to clarify whether this automated retrieval, storage and catalogue display is permitted and supported, and what is required to restore access.
>
> Our last verified successful collection completed on 17 November 2026 at 01:21:09 UTC and obtained 30,742 mobile.de listings. In the November runs we reviewed, the first subsequent refusal was recorded on 19 November 2026 at 23:25:46 UTC. The collector source files and recorded runtime versions were unchanged between those two runs; this does not establish that the outbound IP address or all external conditions were identical.
>
> A single unchanged first-page diagnostic request on 5 December 2026 at 12:20:30 UTC, using Node.js 24.22.1, again returned HTTP 403. The page says “Zugriff verweigert / Unauthorised” and points to your customer support. It does not explain the cause. No retries, further search pages or detail requests were made in that diagnostic run.
>
> Could you explain the refusal and confirm whether access for this use case can be restored? If a different supported connection is required, please identify the relevant team and conditions. Our intended catalogue scope is passenger cars first registered from 2015, with a 48-hour refresh interval. We need newly obtained listings; an old snapshot does not meet our requirement.
>
> This is an inquiry only. Please do not create an account or activate a paid service on our behalf.
>
> Thank you,
>
> AvtoCena

Даты и число исходных объявлений подтверждены [историческими журналами](2026-12-05-europe-historical-recovery.json); совпадение кода/зафиксированного окружения — [сравнением запусков](2026-12-05-europe-startup-request-audit.json); нынешний отказ — [независимо проверенным native-артефактом](2026-12-05-europe-adapter-request-observation4-evidence.json). Публикация новых объявлений и восстановление доступа не состоялись. Отправка внешнего сообщения от имени владельца не поручалась.

## Ранее исследованный официальный вариант — не выбран

Проверено по официальным страницам **05.12.2026**. Запросов к Search API или Ad Stream с данными объявлений не выполнялось; подключение и новые учётные записи не создавались.

- [Обзор API](https://services.mobile.de/manual/index.html) описывает отдельную активацию API-Account и получение реквизитов через поддержку. Дилерский Search API обозначен как доступ к собственным объявлениям продавца. Дополнительно [Search API, параметры customerNumber/customerId](https://services.mobile.de/docs/search-api.html) прямо предупреждает: некоторым API-пользователям доступны только объявления заданных продавцов, и это ограничение применяется автоматически. Поэтому даже наличие API-Account не доказывает доступ ко всему требуемому рынку АвтоЦены.
- [Search API](https://services.mobile.de/docs/search-api.html) требует Basic Authentication. Один поисковый запрос позволяет получить до 2000 объявлений; документация предлагает уточнять запрос для оставшихся результатов. Успешная последняя доступная страница поэтому не доказывает полный рынок. Ответ поиска содержит меньше характеристик, чем загрузка отдельного объявления.
- [Ad Stream](https://services.mobile.de/docs/ad-stream.html) передаёт события создания, изменения и удаления. Нужны активация и авторизация. Документированное восстановление пропущенных событий ограничено 24 часами. Следовательно, подключение лишь раз в 48 часов само по себе не обеспечивает полноту изменений. Это технический вывод из указанного окна; заданный владельцем интервал каталога не изменён.

Эти страницы не устанавливают разрешения конкретного аккаунта АвтоЦены и не предоставляют готовый полный снимок. В проверенных API Overview, Search API, Ad Stream и [официальном changelog](https://services.mobile.de/manual/changelog.html) не найдено объявления о переносе `/consumer/api/search/srp` на новый публичный адрес. Это ограниченный результат проверки документации, а не доказательство отсутствия внутренних изменений сайта.

**Последнее наблюдение 05.12 в 19:20, Красноярск:** старый SRP-запрос с прежними явными заголовками и Node 24.22.1 получил HTTP 403. Фактическая страница содержит «Error Code 403 Zugriff verweigert / Unauthorised»; её 2008 байт совпадают по SHA256 с тремя предыдущими наблюдениями. [Запуск и проверенный артефакт](2026-12-05-europe-adapter-request-observation4-evidence.json). Это установленный отказ конкретного запроса до разбора данных, но не установленная причина отказа, не доказательство блокировки всего источника/IP/аккаунта и не подтверждение необходимости CAPTCHA. Сохранённый штатный сбор 20.11 также получил HTTP 403: [исторические доказательства](2026-12-05-europe-historical-recovery.json).

## Проверка существующего подключения в коде

Проверена версия `6f989ceb1e57ba21e396e23e4ffb9009b807f041`. Настоящие env, хранилища секретов и учётные записи поставщиков в этой проверке не читались.

- [mobile-de-exact-source.ts](../../apps/web/lib/catalog/mobile-de-exact-source.ts) использует прямой consumer SRP/VIP fetch; в его заданных заголовках нет Authorization/Cookie и нет ветки получения mobile.de credentials. [Октябрьское сравнение](2026-12-05-europe-october-working-path.json) подтверждает совпадение файла с успешно работавшей версией.
- [adapters.ts](../../apps/web/lib/catalog/adapters.ts) содержит общий JsonPartnerFeedAdapter с настройками feed URL и Bearer token, но зарегистрирован он для японских/корейских partner и generic источников. Готовой регистрации Europe/mobile.de через него нет.
- [auto-api-che168-client.mjs](../../scripts/lib/auto-api-che168-client.mjs) допускает только платформы che168, dubicars и encar. Поддерживаемый им путь mobile.de не найден; это не проверка состава подписок реального аккаунта поставщика.
- [Europe observer workflow](../../.github/workflows/catalog-next-europe-adapter-request.yml) не передаёт отдельные mobile.de credentials. Это не инвентаризация секретов GitHub.

Вывод ограничен реализацией: найденного готового авторизованного подключения mobile.de в проверенном коде нет. Утверждение «у владельца нет аккаунта» из этой проверки не следует.

## Сохранённый черновик для исследованного, не выбранного варианта

Ниже подготовлен текст обращения; **он не отправлен**. Он запрашивает доступность и охват подключения, а не заказывает услугу и не принимает стоимость.

> We operate AvtoCena (avtocena.com), a vehicle catalogue. Please confirm whether a Search-API account and, if applicable, Ad-Stream access can be made available for the mobile.de passenger-car listings in our catalogue scope: first registration from 2015, without power or engine-displacement limits. We need to know the actual seller coverage, including dealer and private listings; any automatic account-level restrictions; whether initial complete retrieval, storage of source data/images and display in our catalogue are available under the offered access; and request limits, costs and recovery options after an interruption. Our catalogue refresh interval is 48 hours. Please specify how an initial complete dataset and subsequent additions, changes and removals can be obtained within the offered scope. Our previous anonymous consumer SRP request now receives HTTP 403 with “Zugriff verweigert / Unauthorised”; is there a supported connection for this use case?

Если владелец впоследствии выберет этот вариант, после подтверждения конкретного доступа нужно проверить реальную выдачу, состав доступных продавцов, детали объявления и ограничения полноты. Search API имеет другой формат данных: простой заменой URL существующего SRP-адаптера его не подключить. Успешный HTTP 200 или одна доступная страница сами по себе не доказывают полный охват.

Следующий сбор требует работающего разрешённого подключения к данным mobile.de. Существующий переключатель в CRM хранит разрешение владельца на запуск и не заменяет доступ к поставщику: [состояние админки](2026-12-05-europe-admin-state-observation1-evidence.json). Выбор другого поставщика или платного подключения в этой работе не выполнялся.
