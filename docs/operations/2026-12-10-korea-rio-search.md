# Kia Rio в корейском каталоге — 10.12.2026

Статус: адресное исправление подготовлено локально поверх native `4f8010b44e0f49dc1baa23ea083b2b37a5ce0b60`. Оно не опубликовано и не установлено. Изменений feed, host, storage, accepted generation или main не выполнялось.

## Подтверждённая причина

Выбранная модель `Rio` передавалась в поиск без ошибки URL. Текущая сохранённая корейская выдача содержит модель `Pride`, а не `Rio`. При этом общий список подсказок включает отдельную запись Rio из постоянного справочника. В захваченных model records Rio и Pride имеют раздельные IDs и пустые aliases. Корейский компилятор поэтому возвращал для Rio пустой список SQL model terms, а API — корректно исполненный, но неверный для подтверждённого поискового имени результат 0.

Связь названий подтверждается [официальным сообщением Kia от 02.01.2019](https://press.kia.com/es/es/home/notas-de-prensa/press-releases/2019/kia-motors-cierra-el-2018-con-un-incremento-en-sus-ventas-mundia.html): Rio указан как Pride в Корее. Дополнительный [материал Hyundai Motor Group](https://www.hyundaimotorgroup.com/ko/amp/CONT0000000000072507) использует обозначение `프라이드(현지명 리오)`. Это основание только для поиска в принятом корейском каталоге 2015+, а не для объединения всех исторических Pride с Rio или переноса технических характеристик.

## Пять публичных GET до исправления

Чтение выполнено 10.12.2026 в 06:35–06:37 UTC. Каждый ответ ограничен 1 MiB, таймаутом 30 секунд, без redirect и повторов. Использованы только публичные Korean search/models endpoints; полные страницы предложений, поставщик, повторный сбор и общий каталог с Японией не запрашивались.

| UTC | Запрос | Фактический результат |
| --- | --- | --- |
| 06:35:04 | `/api/catalog/search?market=korea&make=Kia&model=Rio&city=Новокузнецк&page=1&pageSize=1` | HTTP 200, `ok:true`, `total:0`, items пусты |
| 06:35:10 | `/api/catalog/models?market=korea&make=Kia&scope=facets&city=Новокузнецк&limit=500` | HTTP 200; 26 моделей Kia, Pride есть, Rio нет; Kia count 30 360 |
| 06:35:13 | `/api/catalog/search?market=korea&make=Kia&city=Новокузнецк&page=1&pageSize=1` | HTTP 200, `ok:true`, `total:30360` |
| 06:37:48 | `/api/catalog/search?market=korea&make=Kia&model=Pride&city=Новокузнецк&page=1&pageSize=1` | HTTP 200, `ok:true`, `total:41`; первая карточка Pride, 2015 год, ID `028787695dbb482b6f7ff09f` |
| 06:37:53 | `/api/catalog/models?market=korea&make=Kia&scope=inventory` | HTTP 200; те же 26 имён моделей, Pride есть, Rio нет |

Три search-ответа и facets указывают одно поколение `gen_korea_48208256829_1`. Inventory response содержит имена без собственного generation field; отдельную привязку этого ответа к поколению не заявляем. Его исходные 572 байта сохранены в `tests/fixtures/korea-kia-models-20261210.json`.

SHA-256 исходных response bytes в том же порядке:

1. `ccdddc600aeab39c75e2237d4eb13806904f83c44d02ebe7c8f32334830ebb21` — 367 байт.
2. `ce62954e84ad1e2d1ad63d0febc09e15dd65c719ecf355bbfc49539e7eb3e151` — 1 988 байт.
3. `546cba026a338b3cf80c4eb9207cd9462e4af2d4fc984e50de7d1ad4beaf5911` — 5 139 байт.
4. `073a127481971185010bf109966d684b9a56ea26afe1dfcca07aba1af5d4f8b7` — 5 185 байт.
5. `442540d2b719d4725397432df76a2a8e3382ecfb501310ce361158f36733814a` — 572 байта.

## Изменение

`korea-model-discovery.ts` задаёт подтверждённые поисковые имена Rio / Рио / Pride / Прайд только для Kia в современном Korean inventory. `korea-query-semantics.mjs` добавляет соответствующие точные пары из уже сохранённого modelPairs к результату обычного компилятора. Пары, IDs, исходные имена, спецификации, цены, FILTER_SEMANTICS receipt и query index не переписываются. Новый индекс или сбор не требуются.

Алиас расширяет только точную базовую модель. Запрос Rio X-Line не подменяется Pride; обратный запрос Pride не захватывает отдельный Rio X-Line. K2, K5 и другие марки не становятся алиасами. Общий matcher других рынков остаётся прежним.

`model-suggestion-loader.ts` добавляет те же aliases при компиляции фактических Korean inventory suggestions. Постоянный глобальный справочник и его fallback при отказе загрузки остаются доступны. Rio не скрывается из списка ради устранения пустого результата.

Одиночный Korean search API и market-page вызывают `searchLocalKorea` до общих result caches; API возвращает `Cache-Control: no-store`. Компилятор создаётся при открытии поколения новым runtime, а локальный facets cache адресуется уже скомпилированными modelTerms. Пустая SQL selection и подтверждённая Pride selection имеют разные ключи. Общий каталог отдельно вызывает тот же Korean reader с сохранёнными make/model/city и прибавляет его результат после соседнего сегмента. Изменений TTL или принудительного сброса хранилища нет.

## Проверка и граница результата

До подключения исправления regression воспроизвела три отказа: подсказка Rio не находила Pride, сохранённый search по URL Rio возвращал 0 вместо строк fixture, обратное поисковое имя не работало.

После исправления 40/40 focused tests прошли, 0 failures/skips: новые alias cases, реальный local SQLite reader, count/facets, URL Rio, русский ввод, Новокузнецк, пагинация без дублей, граница 2015+, отрицательные Rio X-Line/K2/другая марка/другие рынки, общая выдача с пустым соседним сегментом, повторные запросы, сохранение receipt/index/detail bytes и отсутствие fetch в reader. SHA stdout: `a0f95ba9e1ceb80b6668f27fa24fb0bc033e0d5f78e55684713ad0c5495fa08e`. Два изменённых production TS-модуля прошли отдельный `tsc --noEmit`.

Сценарий реального picker дополнен для ширин 390/1440: глобальный Rio и сохранённый Pride, явный выбор Rio, русский текст и отсутствие supplier directory requests. JS/CSS fixture успешно собраны, но браузер здесь не запустился: `/usr/bin/chromium` указывает на отсутствующий `/usr/lib/chromium/chromium`. Browser PASS и установленное исправление не заявляются.

После разрешённой установки нужно сравнить Rio, Рио и Pride на одном фактическом принятом поколении и проверить picker. Число 41 описывает сохранённый pre-fix snapshot, а не обязательный будущий total.
