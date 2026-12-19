# HTTP API

Все JSON-запросы используют `Content-Type: application/json`. Для изменения данных и завершения всех сеансов нужен `Authorization: Bearer <token>`. Ошибки имеют вид `{ "error": "..." }`. Возможные коды: 400 некорректные данные, 401 недействительный токен, 404 отсутствующий объект или путь, 409 конфликт, 422 лестница на старте или финише в режиме без лестниц, 429 лимит входа, 500 внутренняя ошибка. Ответы содержат `X-Request-ID`.

| Метод и путь | Назначение |
| --- | --- |
| `POST /api/login` | `{ "name": "...", "password": "..." }` → JWT и роль. Имя учитывает регистр. Неполные данные дают 400, неверная пара даёт 401 |
| `GET /api/auth/session` | Проверка подписи, срока, роли и версии JWT. При успехе 204 |
| `POST /api/auth/logout-all` | По Bearer-токену увеличивает версию учётных данных текущего администратора. Без тела запроса. При успехе 204, повторное использование старого JWT даёт 401 |
| `GET /api/map` | Данные публичной карты за один запрос. Объект с массивами `floors`, `nodes`, `specialists`, без связей, служебных ID этажей и специалистов, времени создания точек и пустых полей категорий |
| `GET /api/floors` | Этажи: `number`, `name`, `imagePath` |
| `GET /api/nodes` | Точки карты |
| `GET /api/edges` | Связи карты |
| `GET /api/specialists` | Специалисты с `nodeId` |
| `GET /api/route?start=<uuid>&end=<uuid>&accessible=true` | Массив узлов маршрута; `accessible=true` исключает лестницы |
| `GET /api/route?start=<uuid>&end=<uuid>&accessible=true&format=ids` | Упорядоченный массив UUID точек от начала до конца включительно. Данные точек берутся из `/api/map`. Параметр `accessible` работает одинаково во всех форматах |
| `GET /api/route?start=<uuid>&end=<uuid>&accessible=false&format=summary` | `{ "ids": ["…", "…"], "totalWeight": 3 }`. Сумма весов указана в условных единицах. Без `format` возвращаются полные точки. Если допустимого пути нет, сервер отвечает 404 |
| `GET /api/nodes/<uuid>/qr` | PNG QR со ссылкой на настроенный `PUBLIC_BASE_URL` |
| `POST /api/nodes`, `PUT /api/nodes/<uuid>`, `DELETE /api/nodes/<uuid>` | Создать, обновить, удалить точку |
| `POST /api/edges`, `PUT /api/edges/<uuid>`, `DELETE /api/edges/<uuid>` | Создать, обновить вес/активность, удалить связь |
| `POST /api/specialists`, `PUT /api/specialists/<id>`, `DELETE /api/specialists/<id>` | Управление специалистами |
| `GET /health/live`, `GET /health/ready` | Проверка процесса и БД |

Все администраторы имеют роль `admin` и одинаковые права. Личное имя и пароль берутся из `admin_passwords.txt`; audit-событие содержит `actor_id` и `actor_name`. После смены пароля версия учётных данных меняется, поэтому старый JWT больше не принимается.

Точка при создании и обновлении: `floorId` (существующий номер этажа), `name` (1–100 символов), `type` (`cabinet`, `reception`, `exit`, `turn`, `stairs`, `elevator`), `x` и `y` (проценты 0–100). Optional enum: `triage` (`red`, `yellow`, `green`), `careType` (`red`, `green`, `blue`, `purple`, `pediatrics`, `radiology`, `functional_diagnostics`), `patientCategory` (`adult`, `child`). Пустая строка означает отсутствие категории. `id` и `createdAt` из body не принимаются.

Связь при создании: `nodeAId`, `nodeBId` (разные существующие UUID), `weight` (конечное число > 0), `kind` (`walk`, `stairs`, `elevator`), `isActive` (boolean, по умолчанию true). Внутри этажа нужен `walk`; между этажами — одинаковые лестничные или лифтовые portal-узлы с соответствующим `kind`. Обратная пара запрещена. При обновлении передайте `weight` и, при необходимости, `isActive`. Закрытые связи исключаются из маршрута.

Специалист: `nodeId` существующего кабинета, `lastName`, `firstName`, `middleName`, `specialty` (каждое 1–100 символов). Один кабинет может содержать нескольких специалистов.

Режим `accessible=true` в имени API сохранён для клиента; пользовательская формулировка — «Без лестниц». Он не означает проверенную доступность здания.
