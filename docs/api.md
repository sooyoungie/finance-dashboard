# API Contracts

Base URL: `/api/v1`. JSON only. Auth via `Authorization: Bearer <accessToken>` except where noted. The refresh token travels in an httpOnly cookie named `refresh_token`.

Error shape (all failures):
```json
{ "statusCode": 400, "message": "Human readable", "details": ["optional array"] }
```
Pagination shape:
```json
{ "items": [], "total": 0, "page": 1, "limit": 20 }
```

## Auth (Phase 0)

### POST /auth/register
Request:
```json
{ "email": "a@b.com", "password": "min8chars", "displayName": "Andika" }
```
Response `201`:
```json
{ "accessToken": "jwt", "user": { "id": "uuid", "email": "a@b.com", "displayName": "Andika", "baseCurrency": "IDR", "timezone": "Asia/Jakarta" } }
```
Sets `refresh_token` httpOnly cookie. Seeds default categories for the new user.

### POST /auth/login
Request: `{ "email": "a@b.com", "password": "..." }`
Response `200`: same body as register, sets refresh cookie.

### POST /auth/refresh
No body; uses the `refresh_token` cookie.
Response `200`: `{ "accessToken": "jwt" }` and rotates the refresh cookie.
Response `401` if missing/expired/revoked.

### POST /auth/logout
Revokes the current refresh token and clears the cookie. `204`.
Requires access token.

### GET /auth/me
Requires access token. Returns the current user (same `user` object).

## Accounts (Phase 1)

| Method | Path | Notes |
|--------|------|-------|
| GET | /accounts | list (optionally `?archived=`) with computed `balanceMinor` |
| POST | /accounts | create |
| GET | /accounts/:id | one, with computed balance |
| PATCH | /accounts/:id | update name/type/currency/opening balance |
| DELETE | /accounts/:id | soft delete |

Create request:
```json
{ "name": "BCA", "type": "bank", "currency": "IDR", "openingBalanceMinor": 0 }
```
Response item:
```json
{ "id": "uuid", "name": "BCA", "type": "bank", "currency": "IDR", "openingBalanceMinor": 0, "balanceMinor": 1250000, "isArchived": false }
```

## Categories (Phase 1)

| Method | Path | Notes |
|--------|------|-------|
| GET | /categories | `?type=expense` optional |
| POST | /categories | `{ name, type, icon?, color?, parentId? }` |
| PATCH | /categories/:id | |
| DELETE | /categories/:id | blocked if used by transactions |

## Transactions (Phase 1)

| Method | Path | Notes |
|--------|------|-------|
| GET | /transactions | filters: `?from=&to=&categoryId=&accountId=&type=&q=&page=&limit=` |
| POST | /transactions | quick-add |
| GET | /transactions/:id | |
| PATCH | /transactions/:id | |
| DELETE | /transactions/:id | soft delete |

Create request (expense):
```json
{ "type": "expense", "accountId": "uuid", "categoryId": "uuid", "amountMinor": 25000, "occurredOn": "2026-12-13", "note": "kopi", "tags": ["coffee"] }
```
Create request (transfer):
```json
{ "type": "transfer", "accountId": "uuid", "toAccountId": "uuid", "amountMinor": 100000, "occurredOn": "2026-12-13" }
```
Validation: transfer requires `toAccountId` and forbids `categoryId`; income/expense require `categoryId` matching the type.

## Reports (Phase 1, dashboard)

| Method | Path | Response |
|--------|------|----------|
| GET | /reports/monthly-summary?month=2026-12 | `{ month, incomeMinor, expenseMinor, netSavingsMinor, totalBalanceMinor }` |
| GET | /reports/category-breakdown?month=2026-12&type=expense | `[{ categoryId, name, color, totalMinor }]` |
| GET | /reports/cashflow-trend?months=6 | `[{ month, incomeMinor, expenseMinor }]` |

All report queries are computed in SQL (grouped aggregates), never by loading all rows into the API process.

## Budgets (Phase 2)

| Method | Path | Notes |
|--------|------|-------|
| GET | /budgets | `?month=2026-12` (defaults to the current month); each item includes spent, remaining and percent used |
| POST | /budgets | `{ categoryId, month, limitMinor }`, one per category per month |
| PATCH | /budgets/:id | change limit, month or category |
| DELETE | /budgets/:id | |

Response item:
```json
{ "id": "uuid", "categoryId": "uuid", "categoryName": "Food", "categoryColor": "#e91e63", "month": "2026-12", "limitMinor": 500000, "spentMinor": 650000, "remainingMinor": -150000, "overLimit": true, "percentUsed": 130 }
```
`spentMinor` is computed in SQL from this month's expense transactions in that category.

## Recurring rules (Phase 2)

| Method | Path | Notes |
|--------|------|-------|
| GET | /recurring | list with template account/category expanded |
| POST | /recurring | create a rule |
| GET | /recurring/:id | |
| PATCH | /recurring/:id | update template fields, frequency, interval or `isActive` |
| DELETE | /recurring/:id | |
| POST | /recurring/run | materialise due rules now and return `{ created }` |

Create request:
```json
{ "templateType": "expense", "templateAccountId": "uuid", "templateCategoryId": "uuid", "templateAmountMinor": 200000, "templateNote": "rent", "frequency": "monthly", "interval": 1, "startDate": "2026-12-01", "endDate": null }
```
Same template validation as transactions (transfer needs `templateToAccountId`, category must match the type). The API checks due rules hourly and materialises each missed occurrence inside one transaction per rule, then advances `nextRunOn`.

## Insights (Phase 2)

| Method | Path | Response |
|--------|------|----------|
| GET | /reports/insights | `{ month, monthOverMonth: { incomeMinor, expenseMinor, incomeChangePct, expenseChangePct }, topCategory, unusualCategories[] }` |

`unusualCategories` lists categories whose spend this month is at least 30% above their 3-month average and at least 100000 minor units higher.

## Investments (Phase 3)

| Method | Path | Notes |
|--------|------|-------|
| GET | /investments/portfolio | holdings with units, cost basis, market value, gain and allocation |
| POST | /investments/assets | `{ type: "stock" \| "mutual_fund", name, tickerOrCode?, currency? }` |
| PATCH | /investments/assets/:id | rename or change ticker |
| DELETE | /investments/assets/:id | deletes the asset and its prices/transactions |
| POST | /investments/assets/:id/prices | `{ priceMinor, pricedOn }` (upserts that day) |
| GET | /investments/transactions | `?assetId=` optional |
| POST | /investments/transactions | `{ assetId, type: "buy"\|"sell"\|"dividend"\|"fee", units, pricePerUnit, amountMinor?, feeMinor?, occurredOn, fundingAccountId? }` |

Portfolio response:
```json
{ "totalCostMinor": 10315300, "totalValueMinor": 11225338, "totalGainMinor": 910038, "totalGainPct": 8.8,
  "allocation": [{ "type": "stock", "valueMinor": 9200000 }],
  "holdings": [{ "id": "uuid", "type": "stock", "name": "Bank Central Asia", "tickerOrCode": "BBCA", "units": 100, "averageCostMinor": 85150, "costBasisMinor": 8515000, "latestPriceMinor": 92000, "pricedOn": "2026-12-12", "marketValueMinor": 9200000, "gainMinor": 685000, "gainPct": 8, "transactions": 2 }] }
```

## Goals (Phase 4)

| Method | Path | Notes |
|--------|------|-------|
| GET | /goals | list with progress |
| POST | /goals | `{ name, targetMinor, targetDate?, linkedAccountId? }` |
| GET | /goals/:id | |
| PATCH | /goals/:id | update any field |
| DELETE | /goals/:id | |

Progress comes from the linked account's current balance; a goal without a linked account shows zero saved. Response item:
```json
{ "id": "uuid", "name": "Emergency fund", "targetMinor": 50000000, "targetDate": "2027-06-30", "linkedAccountId": "uuid", "linkedAccountName": "BCA", "savedMinor": 43990000, "remainingMinor": 6010000, "percentSaved": 88, "achieved": false, "daysLeft": 199, "monthlyNeededMinor": 906000 }
```

## Forecast (Phase 4)

| Method | Path | Response |
|--------|------|----------|
| GET | /reports/forecast | `?months=6`; current balance, three-month averages and the projected balance per future month |

Projection = today's total balance plus `averageMonthlyNetMinor` compounded per month, where the average is income minus expense over the last three complete months (transfers excluded). `upcomingRecurring` lists active rules due in the next 30 days.

## Currencies (Phase 5)

| Method | Path | Notes |
|--------|------|-------|
| GET | /currencies/rates | latest stored rate per currency (IDR always `1`) |
| POST | /currencies/rates | `{ currency: "USD", rate: 16250.5, date: "2026-12-13" }` upserts by currency + date |
| POST | /currencies/convert | `{ amount: 100000, from: "USD", to: "IDR" }` |
| POST | /currencies/sync | fetch latest USD-based rates from frankfurter.dev and store them as IDR-per-unit; 60s in-process cache |

Rates are quoted as IDR per one unit of the currency. Conversion goes `from -> IDR -> to` and rounds to whole minor units:
```json
{ "amount": 100000, "from": "USD", "to": "IDR", "convertedAmount": 1625050000 }
```
`POST /currencies/sync` fetches the ECB reference rates via
`https://api.frankfurter.dev/v2` for 31 currencies and upserts today's rate for
each. Currencies Frankfurter does not quote (for example IDR itself) keep the
last stored rate or a manual override.

## Subscriptions (Phase 5)

| Method | Path | Notes |
|--------|------|-------|
| GET | /subscriptions | list with `daysUntil`, `overdue`, `dueSoon`, `monthlyEquivalentMinor` |
| GET | /subscriptions/reminders | `?days=7`; active subscriptions due by then (overdue included) plus `count` and `totalMinor` |
| GET | /subscriptions/:id | |
| POST | /subscriptions | `{ name, amountMinor, currency?, accountId?, categoryId?, frequency?, interval?, nextPaymentOn, reminderDays?, notes?, isActive? }` |
| PATCH | /subscriptions/:id | update any field |
| POST | /subscriptions/:id/pay | creates the expense transaction (only when account + category are set), advances `nextPaymentOn`, returns `{ paidOn, transactionId, subscription }` |
| DELETE | /subscriptions/:id | |

`dueSoon` is true when `nextPaymentOn` is within `reminderDays`; `overdue` when it is in the past. The web app shows a reminder banner for everything due within 7 days.

## CSV import / export (Phase 5)

| Method | Path | Notes |
|--------|------|-------|
| GET | /transactions/export | `text/csv` download honouring the usual filters (`from`, `to`, `type`, `categoryId`, `accountId`, `q`) |
| POST | /transactions/import | `{ "csv": "..." }`; returns `{ imported, skipped, errors: [{ line, message }] }` |

CSV header: `date,type,amount_minor,account,category,to_account,note`. Names are matched case-insensitively against the user's accounts and categories; `amount_minor` is a positive integer in minor units. Rows with problems are reported and skipped, valid rows are still imported.

## Demo data

`npm run seed:demo` (in `apps/api`) resets and repopulates a demo user:

- email `demo@example.com`, password `Demo1234!`
- 3 accounts, 4 months of transactions, current-month budgets, 2 recurring rules, 2 assets with prices and investment transactions, 2 goals, 3 subscriptions and a USD exchange rate.

## Attachments / receipts (Phase 6)

Receipts are stored in Postgres (`bytea`), max 5 MB each, types: PNG, JPEG,
WebP, GIF, PDF.

| Method | Path | Notes |
|--------|------|-------|
| POST | /attachments | `multipart/form-data` with `transactionId` + `file`; returns `{ id, transactionId, filename, mimeType, sizeBytes, createdAt }` |
| GET | /attachments | all attachments (latest 200); `?transactionId=<uuid>` filters |
| GET | /attachments/:id/download | returns the file with its stored `Content-Type` and `Content-Disposition: inline` |
| DELETE | /attachments/:id | |

Errors: `400` bad type, `413` file larger than 5 MB, `404` transaction or
attachment not owned by the caller.

## Recurring cron (Vercel)

| Method | Path | Notes |
|--------|------|-------|
| POST | /recurring/cron/run | no JWT; requires `Authorization: Bearer <CRON_SECRET>` (or `x-cron-secret` header). Returns `{ created: n }`. Fails closed with `401` when `CRON_SECRET` is unset or wrong. |

| POST | /recurring/run | JWT required; runs only the caller's due rules |

## Deployed instance

The production API lives at
`https://finance-dashboard-api-zeta.vercel.app/api/v1` with the same contracts.
Swagger is disabled there (`NODE_ENV=production`); run locally and open
`http://localhost:3000/docs`.

## Health

### GET /health
`{ "status": "ok", "db": "up" }` - used by Docker healthcheck and CI smoke.
