Финальный план: рефакторинг + редизайн SmthAboutMap/frontend
Решения (с обоснованием)
Vanilla JS + Vite + ESLint, без React/Vue/TS. Проект мал (~1400 строк JS, 2 экрана), графовый рендеринг через DOM/SVG честнее на vanilla, переписывать работающий продукт рискованно. Vite закрывает реальные боли (сборка, ES-модули, кэшбастинг, dev-прокси).
JSDoc + // @ts-check на ключевых модулях вместо TS — 80% выгоды типизации без переключения языка и шага компиляции. Контракт бэкенда не трогаем (по условию).
Дизайн: направление «Светлая навигация» — светлый кремовый сайдбар, зелёный только в акцентах.
Мобильные: drawer слева.
API-контракт НЕ меняется (структура /api/nodes, /api/route и т.д. остаётся).
Этап 0. Инфраструктура
package.json (type: module, deps fuse.js, devDeps vite, eslint)
vite.config.js (MPA: index+admin, server.proxy /api → localhost:8080)
eslint.config.js (flat, eslint:recommended, browser/ES2022)
.gitignore (node_modules/, dist/)
Dockerfile (multi-stage: node:alpine build → nginx:alpine serve dist/)
Убрать ?v=N кэшбастинг; Fuse.js из CDN → в npm
Этап 1. ES-модули (устранить дубли)
Структура: core/{api,panzoom,store,errors}.js, map/{render,colors,markers,geometry}.js, utils/{dom,cookies,loading}.js, features/{search,route,editor,auth}.js, точки входа main.js/admin.js. Объединить дубли: escapeHTML, getNodeColor, renderDomMarkers (с режимом), раскраска рёбер, маркер-SVG, updateLinesScale (через колбэк panzoom, без window). Удалить мёртвое: animationOffset/animationReq, .route-path-animated, пустой resizeCanvas. stage1.1.svg проверить перед удалением.

Этап 2. Надёжность и безопасность
core/api.js: проверка res.ok во ВСЕХ методах, класс ApiError(status), публичные GET без токена
core/errors.js: error-screen вместо белого экрана; toast-уведомления
Loading-оверлей на init() + индикатор на calculateRoute()
features/editor.js: try/catch на все CUD-операции; debounce на сохранение позиции при drag
features/auth.js: форма входа вместо prompt(), кнопка «Выйти», токен в sessionStorage
Этап 3. Редизайн «Светлая навигация»
Принцип: сайдбар — тёплый кремовый (#faf8f2/#ffffff), зелёный #267359 только в акцентах (бренд-полоска 4px слева, активные состояния, иконки, маркер старта, кнопки действий).

Дизайн-токены (styles/tokens.css): поверхность (--color-bg/surface/surface-alt), текст (--color-text/-muted), акценты (--color-accent/-hover/-soft/-border, --color-warn, --color-danger), семантика маркеров/маршрута, шкалы --radius-*/--space-*/--shadow-*/--transition, --pin-w/--pin-h.

Компоненты редизайна:

Шапка: бренд-блок (зелёная иконка + «Медгард»/«Навигация по клинике») + divider
Поиск: input с иконкой-лупой, зелёная рамка на focus; autocomplete-карточки с иконкой кабинета
Toggle «без лестниц»: чип с ♿, активный → зелёный фон
Карточка назначения: белый фон, мягкая тень, цветная полоска категории, врач приглушённым текстом
Таймлайн маршрута (вместо плоского списка): вертикальная линия, узлы ①②③, старт=зелёный, финиш=оранжевый, переход этажа=узел с иконкой лифта/лестницы; каждый шаг — карточка
Карта: мягкая сцена, fade при смене этажа
Floor controls: сегментированный (1|2|3), активный залит зелёным
Zoom-кнопки +/−/сброс
Маркеры: увеличены (--pin-w/h), старт=зелёная капля с пульсом, финиш=оранжевая, переход с badge ↑; подпись в белой пилюле
Бренд-полоска 4px слева на сайдбаре
Drawer на мобиле: ширина 88vw, мягкая тень, скругление справа, backdrop с блюром, зелёный круглый бургер.

a11y: убрать user-scalable=no, maximum-scale=1.0; ARIA (role=listbox/option/live/alert/switch/button, aria-pressed/checked/label); маркеры кабинетов с tabindex=0 + Enter/Space; :focus-visible везде; prefers-reduced-motion отключает pulse/dash; цвет дублировать текстом.

Чистка CSS: починить var(-accent-color); убрать !important с сайдбара; перенести ВСЕ инлайн-стили в классы; магические числа маркеров → calc() от --pin-w/h.

Этап 4. Приёмка
npm run lint без ошибок; npm run build собирает dist/
Ручной прогон: поиск→маршрут→смена этажа→мобильный drawer; админка: вход→узел→ребро→специалист
nginx.conf работает с dist/