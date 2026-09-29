Финальный план: рефакторинг + редизайн фронтенда SmthAboutMap
Зафиксированные решения
Стек: vanilla JS + Vite + ESLint (без React/Vue/TS)
Объём: глубокий рефакторинг
Фокус: надёжность, устранение дублей, дизайн, a11y
Дизайн: направление «Светлая навигация» — светлый кремовый сайдбар, зелёный только в акцентах
Мобильные: drawer слева (как сейчас, но доработанный)
Этап 0. Инфраструктура сборки
Новые файлы:

frontend/package.json — type: module, scripts dev/build/preview/lint, deps: fuse.js; devDeps: vite, eslint
frontend/vite.config.js — MPA (rollupOptions.input = index.html + admin.html), server.proxy /api → http://localhost:8080
frontend/eslint.config.js — flat-config, eslint:recommended, browser+ES2022
frontend/.gitignore — node_modules/, dist/
frontend/Dockerfile — multi-stage: node:alpine (build) → nginx:alpine (serve dist/)
Убрать ручной cache-busting ?v=N (Vite хеширует сам)
Fuse.js из CDN → в npm-зависимость
Этап 1. ES-модули (устранение дублей)

text
src/
├── main.js              # вход index.html
├── admin.js             # вход admin.html (модуль)
├── core/
│   ├── api.js           # клиент API с проверкой res.ok
│   ├── panzoom.js       # экспорт createPanzoom(), без window
│   ├── store.js         # общее состояние (nodes/edges/floors/...)
│   └── errors.js        # showError/showToast
├── map/
│   ├── render.js        # единая draw()/renderDomMarkers()
│   ├── colors.js        # getNodeColor()/getEdgeColors()
│   ├── markers.js       # SVG-шаблоны маркеров
│   └── geometry.js      # findNodeAt(), getMarkerScale()
├── utils/
│   ├── dom.js           # escapeHTML()
│   ├── cookies.js       # destination cookie
│   └── loading.js       # спиннеры
├── features/
│   ├── search.js        # Fuse + autocomplete (index)
│   ├── route.js         # calculateRoute (index)
│   ├── editor.js        # режимы графа (admin)
│   └── auth.js          # форма входа/logout (admin)
└── styles/              # см. Этап 3
Объединить дубли → 1 модуль: escapeHTML, getNodeColor, renderDomMarkers (с режимом), раскраска рёбер, маркер-SVG, updateLinesScale (через колбэк panzoom, без window).

Удалить мёртвый код: animationOffset/animationReq, .route-path-animated, пустой resizeCanvas. stage1.1.svg проверю перед удалением.

Этап 2. Надёжность и безопасность
core/api.js: проверка res.ok во ВСЕХ методах, класс ApiError со статусом, публичные GET без токена
core/errors.js: единый showError() + error-screen вместо белого экрана при падении init()
Loading-оверлей при инициализации + индикатор при построении маршрута
features/editor.js: try/catch с toast на все create/update/delete; debounce на сохранение позиции при drag
features/auth.js: форма входа вместо prompt(), кнопка «Выйти», токен в sessionStorage
Этап 3. Редизайн — направление «Светлая навигация»
Принцип
Сайдбар становится светлым кремовым (--color-surface-alt: #f7f4ec → белый с тёплым подтоном). Зелёный #267359 уходит только в акценты: бренд-полоска слева, активные состояния, иконки, кнопки действий, маркер старта. Это снимает «давящее» ощущение и повышает читаемость для пожилых пациентов.

Дизайн-токены (styles/tokens.css)

css
:root {
  /* поверхность */
  --color-bg: #f7f4ec;            /* бежевый фон карты */
  --color-surface: #ffffff;        /* карточки */
  --color-surface-alt: #faf8f2;    /* сайдбар — тёплый кремовый */
  /* текст */
  --color-text: #2d3a34;
  --color-text-muted: #6b7a73;
  --color-text-on-accent: #ffffff;
  /* акценты (палитру НЕ меняем) */
  --color-accent: #267359;
  --color-accent-hover: #1d5c46;
  --color-accent-soft: rgba(38,115,89,.10);
  --color-accent-border: rgba(38,115,89,.20);
  --color-warn: #ff7300;
  --color-danger: #e74c3c;
  /* семантика маркеров/маршрута */
  --route-adult: #4169e1; --route-child: #32cd32;
  --marker-care-red/green/blue/purple, --marker-cabinet, --marker-triage-yellow;
  /* шкалы */
  --radius-sm: 8px; --radius-md: 12px; --radius-lg: 20px;
  --space-1..6: 4/8/12/16/20/24px;
  --shadow-sm: 0 1px 3px rgba(0,0,0,.06);
  --shadow-md: 0 4px 16px rgba(0,0,0,.08);
  --shadow-lg: 0 12px 32px rgba(0,0,0,.12);
  --transition: .3s cubic-bezier(.4,0,.2,1);
  /* маркеры */
  --pin-w: 28px; --pin-h: 40px;
}
Компоненты редизайна
Шапка сайдбара — бренд-блок: зелёная квадратная иконка-плейсхолдер + «Медгард» / «Навигация по клинике». Лёгкий divider снизу.
Поиск — крупный input с серой рамкой, иконка-лупа слева, на focus — зелёная рамка + мягкая тень. Подсказки autocomplete — карточки с иконкой кабинета.
Toggle «без лестниц» — в виде «чипа» с иконкой ♿; в активном состоянии — зелёный фон.
Карточка назначения — единый стиль: белый фон, мягкая тень, слева цветная полоска по категории кабинета, заголовок «Кабинет 256», под ним врач + специальность мелким приглушённым текстом.
Таймлайн маршрута (вместо плоского списка) — вертикальная линия с узлами:
① старт (зелёный круг), ②③ промежуточные, последний — финиш (оранжевый)
переход этажа — отдельный узел с иконкой лифта/лестницы и подписью «↑ лифт · 2 этаж»
каждый шаг — карточка с действием
Карта — мягкая «сцена»: круглые тени, плавный fade при смене этажа.
Floor controls — сегментированный контрол (1|2|3), активный — залит зелёным.
Zoom-кнопки (+/−/сброс) — вертикальная группа справа.
Маркеры — увеличены и унифицированы: старт = зелёная капля с пульсом, финиш = оранжевая, переход = с badge «↑». Текст-подпись в белой пилюле.
Бренд-полоска слева на сайдбаре (4px зелёная) — тонкий якорь идентичности.
Drawer на мобиле (слева)
Оставить выезжающую слева панель, но:

Ширина 88vw, мягкая тень, скругление справа
Backdrop с блюром
Кнопка-бургер в виде зелёного круга
На мобиле pinch-zoom страницы разрешён (см. a11y)
Доступность (a11y)
Убрать user-scalable=no, maximum-scale=1.0 — разрешить системный зум
#autocomplete-list → role="listbox", опции role="option"
#route-steps, #destination-info → aria-live="polite"
error-screen → role="alert"
Toggle → role="switch", aria-checked
Кликабельные маркеры кабинетов → role="button", tabindex="0", aria-label, обработка Enter/Space
Кнопки этажей → aria-pressed
Цвет дублировать текстом/иконкой (в карточке назначения — текстовая метка категории)
:focus-visible стили на всех интерактивных элементах
prefers-reduced-motion → отключить pulse/dash
Чистка CSS
Починить var(-accent-color) → var(--color-accent) в .btn-primary:hover
Убрать !important с сайдбара (пересмотреть наследование .glass-panel)
Перенести ВСЕ инлайн-стили из HTML в классы (#route-info, #destination-info, admin-tabs и т.д.)
Магические числа маркеров → calc() от --pin-w/--pin-h
Этап 4. Приёмка
npm run lint — без ошибок
npm run build — собирается в dist/
Ручной прогон: поиск → маршрут → смена этажа → мобильный drawer; админка: вход → узел → ребро → специалист
nginx.conf остаётся рабочим с dist/
Вне scope
React/Vue/TS, изменения бэкенда и API-контракта, тестовый фреймворк