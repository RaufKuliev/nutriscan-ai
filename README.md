# NutriScan AI

Веб-приложение для подсчёта калорий и БЖУ по фото еды с помощью ИИ. Сфотографируйте приём пищи — модель распознаёт продукты и оценивает калорийность, белки, жиры и углеводы; результат можно отредактировать перед сохранением. Дашборд считает дневную/недельную норму, стрик регулярности, а данные можно экспортировать или получать push-напоминания.

Полная спецификация продукта: [specs/nutriscan-ai.md](specs/nutriscan-ai.md).

## Возможности

- **Распознавание еды по фото** — загрузка фото → распознавание через vision-модель (OpenRouter, `openai/gpt-4o-mini`) → редактируемые калории/БЖУ/вес → сохранение в дневник.
- **Профиль и нормы** — пол/возраст/рост/вес/активность/цель, дневная норма калорий по формуле Миффлина-Сен-Жеора, ручная коррекция нормы, прогресс-бары за день и неделю.
- **Стрики** — счётчик дней подряд с хотя бы одним залогированным приёмом пищи.
- **Ручное добавление** — поиск блюда по базам Open Food Facts и USDA FoodData Central с автокомплитом, ручной ввод, если ничего не найдено, избранное для быстрого повторного добавления.
- **Сканер штрихкодов** — сканирование камерой (ZXing) или по фото, поиск в Open Food Facts, локальное кэширование неизвестных штрихкодов.
- **Экспорт** — выгрузка дневника за произвольный период в `.xlsx` или `.csv`.
- **Push-уведомления** — напоминания залогировать приём пищи в настраиваемое пользователем время (Web Push API).

## Стек

- **Backend**: Bun + Hono + Prisma + PostgreSQL, JWT-аутентификация, Zod-валидация, OpenAPI.
- **Webapp**: React + Vite + TanStack Query/Form/Router (CSR).
- **Website**: отдельный Astro-проект для публичных страниц (в этом продукте не используется — приложение полностью закрыто авторизацией).
- **Интеграции**: OpenRouter (vision), Open Food Facts, USDA FoodData Central, Web Push (`web-push` + VAPID).
- **Контракты**: общие Zod-схемы в `packages/contracts`, используются и бэкендом, и клиентом.

## Быстрый старт

Установите зависимости:

```bash
bun install
```

Поднимите локальный PostgreSQL и MinIO (S3-совместимое хранилище для фото) через Docker Compose:

```bash
docker compose up -d postgres
bun run scripts/ensure-minio.mjs
```

Создайте env-файл бэкенда и заполните ключи (OpenRouter, при желании USDA, VAPID для push-уведомлений — см. `backend/.env.example`):

```bash
cp backend/.env.example backend/.env
```

```powershell
# Windows PowerShell
Copy-Item backend/.env.example backend/.env
```

VAPID-пару для Web Push можно сгенерировать локально:

```bash
bun -e "console.log(require('web-push').generateVAPIDKeys())"
```

Примените миграции и запустите бэкенд и клиент в отдельных терминалах:

```bash
bun run --cwd backend prisma:deploy
bun run dev:backend
bun run dev:webapp
```

Приложение будет доступно на `http://localhost:5173` (backend — `http://localhost:3000`).

## Команды

- `bun run typecheck` — проверка типов во всех workspace.
- `bun run architecture:check` — проверка границ модулей (backend layering, feature boundaries).
- `bun run test:contracts` — тесты общих Zod-схем.
- `bun run test:backend` — unit- и integration-тесты бэкенда.
- `bun run test:backend:integration` — только integration-тесты (реальный Postgres + внешние API).
- `bun run test:webapp` — unit-тесты клиента.
- `bun run e2e:webapp` — Playwright E2E (auth, фото-распознавание, ручное добавление, штрихкод, экспорт, напоминания).
- `bun run --cwd backend prisma:migrate` — создать/применить Prisma-миграцию в разработке.
- `bun run --cwd backend start:cron notifications:push:send-due` — вручную запустить рассылку push-напоминаний.

## Структура проекта

- `backend/src/modules/{auth,nutrition,profile,foods,notifications}` — бэкенд-модули (transport → application → domain/ports → infrastructure).
- `webapp/src/features/{auth,nutrition,profile,foods,notifications}` — клиентские фичи.
- `packages/contracts` — общие Zod-схемы и типы.
- `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/LOCAL_DATABASE.md`, `docs/STORAGE.md` — инженерная документация: границы модулей, тестовая стратегия, локальная БД, хранилище файлов.

## Лицензия

Проект построен на шаблоне [`vibe`](https://github.com/di-sukharev/vibe) (Dima Sukharev) и распространяется под Apache License 2.0 — см. [LICENSE](LICENSE) и [NOTICE](NOTICE).
