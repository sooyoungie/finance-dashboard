# Decisions Log

Architecture decisions for the Personal Finance Dashboard. Each entry: the choice, the reason, and any consequence. Update this file whenever a contract or schema decision changes.

## Stack choices (open items from the brief)

| Area | Choice | Why |
|------|--------|-----|
| UI library | **Angular Material** | Official Angular team library, best accessibility and theming support, stable long-term, keeps the app consistent with Angular conventions. |
| ORM / migrations | **Prisma** | Declarative schema, generated typed client, first-class migration files, and no accidental auto-sync in production (`prisma migrate deploy` only). Great DX for a solo project. |
| Charts | **ngx-echarts** | Declarative Angular wrapper over ECharts, rich financial chart types (line, pie, bar), good responsive defaults, less hand-rolled canvas code than Chart.js. |

## Data & money

- **Money is stored as integers in the smallest currency unit** (`bigint`, column suffix `_minor`). IDR has no minor unit in practice, but we keep the `_minor` convention so the app stays currency-agnostic. Never floats.
- **Investment units/quantities** use `numeric(20,6)`.
- **Derived values are never stored by hand**: account balances, investment units, average cost and gain/loss are computed from transactions. Corrections happen by editing transactions.
- **Transfers are not expenses**: they move money between accounts and (optionally) fund investments, and are excluded from income/expense totals.
- **Soft delete** for `transactions` and `accounts` via `deleted_at`, so history and balances stay recoverable.
- **All timestamps in UTC**, displayed in the user's timezone (default `Asia/Jakarta`).

## Security & tenancy

- **Every table carries `user_id`** and every query is scoped to the authenticated user. Tenant isolation is proven by e2e tests (user A cannot read/modify user B's data).
- **Auth**: email + password, argon2 hashing, short-lived JWT access token (in memory / Authorization header) + refresh token in an httpOnly cookie. Refresh tokens are rotated on use.
- **CORS** is locked to the web origin from `WEB_ORIGIN`.
- **Rate limiting** on auth endpoints (`@nestjs/throttler`).

## API

- Prefix `/api/v1`, REST, plural nouns.
- Consistent error shape: `{ statusCode, message, details? }`.
- Pagination: `?page=&limit=` returning `{ items, total, page, limit }`.
- Aggregations for the dashboard are computed in SQL, not by shipping all rows to the client.

## Frontend

- Feature-based folders: `/core`, `/shared`, `/features/{dashboard,transactions,accounts,budgets,investments,...}`.
- Angular signals for state, small service-based store per feature.
- Mobile-first, accessible, consistent loading/empty/error states.
- Currency formatting through one shared pipe using `Intl.NumberFormat`.
- **Custom "quiet ledger" design system** instead of default Material theming:
  warm bone paper, deep pine, marigold accent, brick for negative money.
  Bricolage Grotesque for display/money, Instrument Sans for body, tabular
  numerals. Flat bordered cards with ledger tick rules, full dark-mode tokens.
- **Bundled SVG logos, no runtime CDN** for banks/wallets (accounts) and
  subscription services, with brand colors and an initials fallback for
  unknown names.
- **Live FX from frankfurter.dev** with a 60-second in-process cache and a
  manual override for currencies the API does not cover.

## Open questions (to confirm with the owner)

- Credit-card accounts: do we model "available credit" or just a negative balance? (Assumption: balance is negative when owed; `opening_balance_minor` can be negative.)
- Investment price auto-fetch: left behind an interface, manual entry first.

## Deployment (resolved)

- **Vercel + Neon** for the hosted test app. The API ships as one CJS bundle
  (`apps/api/dist/server.cjs`) produced by esbuild because NestJS 12's
  dependencies are ESM-only and Vercel's CJS lambda loader rejects them;
  `@fastify/static`, `@nestjs/microservices`, `@nestjs/websockets`, `argon2`
  and `swagger-ui-dist` stay external.
- Swagger is disabled when `NODE_ENV=production`: `swagger-ui-dist` resolves
  assets at runtime with `createRequire`, which Vercel's file tracing does not
  capture and the lambda crashes on boot.
- Recurring rules run hourly through the root `vercel.json` cron hitting
  `/recurring/cron/run`, protected by `CRON_SECRET` (fails closed). The local
  in-process timer is harmless because rules advance by `nextRunOn`.
