# 10.12.2026 — локальное исправление полосы марок

База: `4f8010b44e0f49dc1baa23ea083b2b37a5ce0b60`. Изменение подготовлено локально; публикация и проверка установленного сайта не выполнялись.

## Подтверждённое различие обработчиков

В исходнике полосы выбор марки напрямую вызывал `router.replace`, а боковая панель изменяла общий draft и применяла его через существующие debounce, `submitted`, `startTransition`, `router.push` и сохранение позиции. Полоса также не имела маркера, исключающего перехват клика общим RoutePreloader. Обработчик wheel записывал `scrollLeft` при `scroll-smooth`; Shift-wheel всегда читал `deltaY`, включая события с горизонтальным `deltaX` и нулевым `deltaY`.

Сравнение исходников `5750359b0f5b04584f96d239fce4158cd2a4a863` и базы подтвердило одинаковые `BrandLogoRail`, `brand-navigation`, `CatalogSelectionContext`, `RoutePreloader`, центральный apply-effect и обработчик марки в `CatalogFilters`. Это сравнение кода, не самостоятельная проверка live SHA или измерение задержки браузера.

## Изменение

- В существующий CatalogSelectionProvider добавлен scoped контекст. Один CatalogFilters публикует текущую марку и functional setter своего draft; desktop form и mobile portal используют этот же экземпляр. Полоса передаёт изменение ему и возвращает управление без второй навигации. Два быстрых выбора вычисляются из актуального draft.
- Прежний apply-effect остаётся без изменений: city, market, source, preparedCut, UTM, debounce, дедупликация и восстановление позиции используют механизм бокового фильтра. Смена марки очищает модель и зависимый chassis.
- Горизонтальный wheel применяется сразу, с нормализацией pixel/line/page и обоих вариантов Shift-wheel. Вертикальный wheel, pinch zoom, touch и достижение края не блокируются новым обработчиком. Mouse drag сохраняет подавление случайного клика.
- Ссылки сохраняют href, keyboard и modified-click; каталог исключён из общего RoutePreloader. Homepage brand-directory сохраняет свой путь. В автономном экземпляре без фильтров остаётся URL fallback с push и scroll:false.

## Локальная проверка

26 из 26 focused tests прошли, без пропусков:

```sh
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test --test-concurrency=1 tests/catalog-brand-rail-interactions.test.ts tests/catalog-brand-navigation.test.ts tests/catalog-brand-rail-ui.test.ts tests/catalog-filter-brand-polish.test.ts tests/catalog-filter-single-autoapply.test.ts tests/catalog-filter-scroll.test.ts tests/catalog-brand-routing.test.ts tests/catalog-market-selection.test.ts tests/catalog-filter-followup.test.ts
node node_modules/typescript/bin/tsc -p apps/web --noEmit --incremental false
BRAND_RAIL_BUILD_ONLY=1 node tests/browser/catalog-brand-rail.mjs
```

TypeScript и сборка fixture прошли. Fixture использует реальные компоненты, локальные данные и искусственную задержку router. В нём заданы wheel/trackpad/Shift-wheel, вертикальная прокрутка, touch, mouse drag, быстрый выбор двух марок, sidebar/mobile parity, URL/reset/Back/keyboard/scroll и отсутствие лишней навигации/prefetch.

Chromium в этом окружении отсутствует: wrapper `/usr/bin/chromium` не находит `/usr/lib/chromium/chromium`, Playwright executable также отсутствует. Поэтому browser report содержит `buildOnly:true`, `passed:false`, `cases:[]`. Интерактивные сценарии требуют отдельного запуска `node tests/browser/catalog-brand-rail.mjs` с доступным Chromium. Сборка fixture не подтверждает browser acceptance, Next/RSC или улучшение production latency.
