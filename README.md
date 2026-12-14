# Personal Finance Dashboard

A single-owner personal finance web app: track cashflow, monthly status, budgets and simple investments. Monorepo with an Angular web app and a NestJS API on PostgreSQL.

## Stack

| Layer | Choice |
|-------|--------|
| Web | Angular (standalone, signals, new control flow), Angular Material, SCSS |
| API | NestJS (TypeScript, strict), REST + Swagger, class-validator DTOs |
| Data | PostgreSQL 16, Prisma (migrations only in prod) |
| Auth | Email + password (argon2), JWT access token + rotating refresh token in an httpOnly cookie |
| Infra | Docker Compose (postgres, api, web), GitHub Actions CI |

Key decisions and their rationale live in [`docs/decisions.md`](docs/decisions.md).

## Repository layout

```
finance-dashboard/
  apps/
    api/            NestJS API (Prisma, auth, health)
      prisma/       Schema + migrations
      src/
        auth/       Register / login / refresh / logout / me
        prisma/     PrismaService (Postgres driver adapter)
        common/     Shared decorators
    web/            Angular app
      src/app/
        core/       Auth service, interceptor, guards, theme
        shared/     Pipes (currency)
        features/   auth, dashboard, placeholder sections
        layout/     Responsive shell (sidebar + mobile bottom nav)
  docs/             decisions, schema, API contracts
  docker-compose.yml
```

## Prerequisites

- Node.js 22+ (built and tested on Node 26)
- Docker Desktop (for PostgreSQL, or full stack)
- npm

## Local development

```bash
# 1. Environment
cp .env.example .env            # root (used by docker compose)
cp .env.example apps/api/.env   # api runtime + Prisma migrations

# 2. Database
docker compose up -d postgres

# 3. Install
npm run install:all            # installs apps/api and apps/web

# 4. Migrate + generate the Prisma client
npm --prefix apps/api run prisma:deploy   # or prisma:migrate in dev
npm --prefix apps/api run prisma:generate

# 5. Run both apps (two terminals)
npm run dev:api                # http://localhost:3000/api/v1  (Swagger at /docs)
npm run dev:web                # http://localhost:4200
```

If `localhost` resolves to IPv6 first on your machine, use `127.0.0.1` in `DATABASE_URL`.

## Full stack in Docker

```bash
docker compose up --build
```

- Web: http://localhost:4200
- API: http://localhost:3000/api/v1 (Swagger: http://localhost:3000/docs)
- Postgres: localhost:5432

## Testing

```bash
npm --prefix apps/api test        # unit (vitest)
npm --prefix apps/api test:e2e    # e2e
npm --prefix apps/api lint        # oxlint
npm --prefix apps/web test        # Angular unit tests
npm --prefix apps/web build       # production build
```

## API overview

Base path `/api/v1`. See [`docs/api.md`](docs/api.md) for full contracts.

| Method | Path | Notes |
|--------|------|-------|
| GET | /health | `{ status, db }` |
| POST | /auth/register | creates user + default categories, sets refresh cookie |
| POST | /auth/login | |
| POST | /auth/refresh | rotates the refresh token |
| POST | /auth/logout | revokes refresh token |
| GET | /auth/me | current user |

## Data model

Money is stored as `bigint` in the smallest currency unit (`*_minor`); investment units use `numeric(20,6)`. Every table carries `user_id`. Transactions and accounts use soft delete. See [`docs/schema.md`](docs/schema.md).

## Roadmap

Phase 0 (this delivery): foundation, auth, layout, theme, docs, CI.
Phase 1: accounts, categories, transactions, dashboard reports.
Phase 2: budgets, recurring rules, insights.
Phase 3: investments. Phase 4: forecast, goals. Phase 5: CSV, PWA, 2FA.
