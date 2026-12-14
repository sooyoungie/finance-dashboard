# Personal Finance Dashboard

A single-owner personal finance web app: track cashflow, budgets, subscriptions,
investments and goals, with receipts, multi-currency and CSV import/export.
Monorepo with an Angular web app and a NestJS API on PostgreSQL.

## Live deployment

| Piece | URL / value |
|---|---|
| Web app | <https://finance-dashboard-web-teal.vercel.app> |
| API | <https://finance-dashboard-api-zeta.vercel.app/api/v1> |
| Health | <https://finance-dashboard-api-zeta.vercel.app/api/v1/health> |
| Database | Neon free-tier PostgreSQL (`spring-dew-37912210`, pooled endpoint) |
| Hosting | Vercel hobby tier, team `tqq1` |
| Demo login | `demo@example.com` / `Demo1234!` |

The full deployment guide (including how to redeploy) is in
[`DEPLOY.md`](DEPLOY.md).

## Stack

| Layer | Choice |
|-------|--------|
| Web | Angular (standalone, signals, new control flow), Angular Material, SCSS |
| API | NestJS (TypeScript, strict), REST, class-validator DTOs. Swagger at `/docs` in development |
| Data | PostgreSQL 16, Prisma (migrations only in prod) |
| Auth | Email + password (argon2), JWT access token + rotating refresh token in an httpOnly cookie |
| Charts | ngx-echarts (ECharts) |
| FX rates | [frankfurter.dev](https://frankfurter.dev) (ECB reference rates), manual override for uncovered currencies |
| Infra | Docker Compose (postgres, api, web) for local; Vercel + Neon for the hosted test app |

Key decisions and their rationale live in [`docs/decisions.md`](docs/decisions.md).

## Repository layout

```
finance-dashboard/
  apps/
    api/            NestJS API (Prisma, auth, all modules)
      prisma/       Schema + migrations
      src/
        auth/       Register / login / refresh / logout / me
        accounts/   Accounts with balances
        categories/ Categories
        transactions/ Transactions + CSV import/export
        attachments/ Receipts (stored in Postgres, 5 MB cap)
        budgets/    Monthly budgets
        recurring/  Recurring rules + cron materialisation
        investments/ Assets, prices, buy/sell/dividend/fee transactions
        goals/      Savings goals with progress + forecast
        currencies/ Exchange rates + conversion + Frankfurter sync
        subscriptions/ Subscriptions + reminders + pay action
        reports/    Dashboard aggregates, insights, forecast
        prisma/     PrismaService (Postgres driver adapter)
        common/     Shared decorators
    web/            Angular app
      src/app/
        core/       Auth service, interceptor, guards, theme
        shared/     Pipes, brand catalogs (banks/wallets, subscription services)
        features/   auth, dashboard, accounts, categories, transactions,
                   budgets, recurring, investments, goals, currencies,
                   subscriptions
        layout/     Responsive shell (sidebar + mobile bottom nav)
  docs/             decisions, schema, API contracts
  public/logos/     Bundled SVG logos (banks, wallets, subscription services)
  docker-compose.yml
```

## Feature tour

- **Dashboard**: total balance hero, monthly income/expense/net, cashflow trend,
  spending by category, month-over-month insights, net-worth forecast, recent
  activity.
- **Accounts**: bank/e-wallet/cash accounts with live balances and branded
  logos for Indonesian banks and wallets (BCA, Mandiri, BNI, BRI, Jenius, blu,
  SeaBank, Jago, GoPay, OVO, DANA, ShopeePay, LinkAja, and more).
- **Transactions**: filterable ledger, transfers, CSV import/export, receipt
  attachments with inline thumbnails.
- **Budgets**: monthly limits per category with spent/remaining/percent.
- **Recurring rules**: hourly materialisation of due rules (local timer or the
  Vercel cron endpoint).
- **Investments**: assets (stock/mutual fund), manual prices, buy/sell/dividend/
  fee transactions, portfolio value and allocation.
- **Goals**: target + optional linked account, progress, monthly saving hint.
- **Currencies**: Frankfurter-synced rate board, converter, manual override.
- **Subscriptions**: branded cards (Netflix, Spotify, and 50+ bundled logos),
  due-soon reminders, one-click pay that records the expense.
- **Design**: custom "quiet ledger" system (bone paper, pine, marigold), light
  and dark mode, mobile-first at 320px+.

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

## Demo data

`npm --prefix apps/api run seed:demo` resets and repopulates a demo user
(`demo@example.com` / `Demo1234!`): 3 accounts, 4 months of transactions,
budgets, recurring rules, investments, goals, subscriptions and a USD rate.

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
| GET/POST | /accounts | accounts with computed balances |
| GET/POST | /transactions | ledger, with filters |
| GET/POST | /transactions/export, /transactions/import | CSV |
| GET/POST | /attachments | receipts (5 MB cap) |
| GET/POST | /budgets | monthly budgets |
| GET/POST | /recurring | recurring rules + `/recurring/run` + cron endpoint |
| GET/POST | /investments/portfolio, /investments/assets, /investments/transactions | investments |
| GET/POST | /goals | savings goals |
| GET/POST | /currencies/rates, /currencies/convert, /currencies/sync | FX |
| GET/POST | /subscriptions, /subscriptions/reminders, /subscriptions/:id/pay | subscriptions |
| GET | /reports/monthly-summary, /reports/category-breakdown, /reports/cashflow-trend, /reports/insights, /reports/forecast | reports |

## Data model

Money is stored as `bigint` in the smallest currency unit (`*_minor`); investment
units use `numeric(20,6)`. Every table carries `user_id`. Transactions and
accounts use soft delete. See [`docs/schema.md`](docs/schema.md).

## Delivered phases

- **Phase 0**: foundation, auth, layout, theme, docs, CI.
- **Phase 1**: accounts, categories, transactions, dashboard reports.
- **Phase 2**: budgets, recurring rules, insights.
- **Phase 3**: investments (assets, prices, portfolio).
- **Phase 4**: goals, net-worth forecast.
- **Phase 5**: multi-currency (Frankfurter), CSV import/export, subscriptions
  with reminders, branded subscription cards.
- **Phase 6**: receipt attachments, Indonesian bank/wallet logos for accounts,
  full custom design system, mobile revamp, Vercel + Neon deployment.
