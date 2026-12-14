# Database Schema (Phases 0-2)

Target: PostgreSQL 16, managed by Prisma migrations. All money columns are `bigint` with `_minor` suffix. All timestamps are `timestamptz` in UTC.

## ERD (overview)

```mermaid
erDiagram
    users ||--o{ accounts : owns
    users ||--o{ categories : owns
    users ||--o{ transactions : owns
    users ||--o{ recurring_rules : owns
    users ||--o{ budgets : owns
    users ||--o{ goals : owns
    users ||--o{ assets : owns
    users ||--o{ investment_transactions : owns
    users ||--o{ exchange_rates : stores
    users ||--o{ subscriptions : tracks

    accounts ||--o{ subscriptions : charged
    categories ||--o{ subscriptions : classifies

    accounts ||--o{ transactions : "from account"
    accounts ||--o{ transactions : "to account (transfer)"
    categories ||--o{ transactions : classifies
    categories ||--o{ budgets : limits
    categories }o--o| categories : parent
    recurring_rules ||--o{ transactions : generates
    assets ||--o{ asset_prices : has
    assets ||--o{ investment_transactions : has
```

## Tables

### users
| column | type | notes |
|--------|------|-------|
| id | uuid PK | `gen_random_uuid()` |
| email | text UNIQUE NOT NULL | lowercased |
| password_hash | text NOT NULL | argon2 |
| display_name | text | |
| base_currency | char(3) NOT NULL default 'IDR' | |
| timezone | text NOT NULL default 'Asia/Jakarta' | |
| created_at | timestamptz NOT NULL default now() | |

### refresh_tokens
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | on delete cascade |
| token_hash | text NOT NULL | sha256 of the raw token |
| expires_at | timestamptz NOT NULL | |
| revoked_at | timestamptz | rotation revokes the old one |
| created_at | timestamptz NOT NULL default now() | |
Index: `(user_id)`, `(token_hash)`.

### accounts
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| name | text NOT NULL | |
| type | enum(bank, cash, ewallet, credit_card, investment) | |
| currency | char(3) NOT NULL default 'IDR' | |
| opening_balance_minor | bigint NOT NULL default 0 | can be negative (credit card) |
| is_archived | boolean NOT NULL default false | |
| deleted_at | timestamptz | soft delete |
| created_at | timestamptz NOT NULL default now() | |
Index: `(user_id, is_archived)`.

### categories
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| name | text NOT NULL | |
| type | enum(income, expense) | |
| icon | text | |
| color | text | |
| parent_id | uuid FK categories nullable | |
| is_default | boolean NOT NULL default false | |
| created_at | timestamptz NOT NULL default now() | |
Unique: `(user_id, name, type)`.

### transactions
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| type | enum(income, expense, transfer) | |
| account_id | uuid FK accounts | |
| to_account_id | uuid FK accounts nullable | required only for transfer |
| category_id | uuid FK categories nullable | null for transfer |
| amount_minor | bigint NOT NULL CHECK > 0 | |
| occurred_on | date NOT NULL | |
| note | text | |
| tags | text[] NOT NULL default '{}' | |
| recurring_rule_id | uuid FK recurring_rules nullable | |
| created_at | timestamptz NOT NULL default now() | |
| deleted_at | timestamptz | soft delete |
Indexes: `(user_id, occurred_on)`, `(user_id, category_id)`, `(user_id, account_id)`, partial index where `deleted_at is null`.

### recurring_rules
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| template_type | enum(income, expense, transfer) | |
| template_account_id | uuid FK accounts | |
| template_to_account_id | uuid FK accounts nullable | |
| template_category_id | uuid FK categories nullable | |
| template_amount_minor | bigint NOT NULL | |
| template_note | text | |
| frequency | enum(daily, weekly, monthly, yearly) | |
| interval | int NOT NULL default 1 | |
| start_date | date NOT NULL | |
| end_date | date | |
| next_run_on | date NOT NULL | |
| is_active | boolean NOT NULL default true | |
| created_at | timestamptz NOT NULL default now() | |

### budgets
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| category_id | uuid FK categories | |
| month | date NOT NULL | first day of month |
| limit_minor | bigint NOT NULL | |
Unique: `(user_id, category_id, month)`.

### goals
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| name | text NOT NULL | |
| target_minor | bigint NOT NULL | |
| target_date | date | |
| linked_account_id | uuid FK accounts nullable | |
| created_at | timestamptz NOT NULL default now() | |

### exchange_rates (Phase 5)
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| currency | char(3) NOT NULL | |
| rate | numeric(20,10) NOT NULL | IDR per one unit |
| as_of | date NOT NULL | |
| created_at | timestamptz NOT NULL default now() | |
Unique: `(user_id, currency, as_of)`. Index: `(user_id, currency)`.

### subscriptions (Phase 5)
| column | type | notes |
|--------|------|-------|
| id | uuid PK | |
| user_id | uuid FK users | |
| name | text NOT NULL | |
| amount_minor | bigint NOT NULL | |
| currency | char(3) NOT NULL default 'IDR' | |
| account_id | uuid FK accounts nullable | on delete set null |
| category_id | uuid FK categories nullable | on delete set null |
| frequency | enum(daily, weekly, monthly, yearly) | |
| interval | int NOT NULL default 1 | |
| next_payment_on | date NOT NULL | drives reminders |
| reminder_days | int NOT NULL default 3 | |
| is_active | boolean NOT NULL default true | |
| notes | text | |
| created_at | timestamptz NOT NULL default now() | |
Index: `(user_id, is_active, next_payment_on)`.

## Phase 3 tables (documented now, created later)

- **assets**: id, user_id, type(stock, mutual_fund), name, ticker_or_code, currency
- **asset_prices**: id, asset_id, price_minor (or numeric NAV), priced_on, source(manual, api)
- **investment_transactions**: id, user_id, asset_id, type(buy, sell, dividend, fee), units numeric(20,6), price_per_unit, amount_minor, fee_minor, occurred_on, funding_account_id
- **net_worth_snapshots** (later phase): id, user_id, snapshot_on, assets_minor, liabilities_minor

## Derived-value rules

- **Account balance** = `opening_balance_minor`
  + sum(income into account)
  - sum(expense from account)
  - sum(transfers out)
  + sum(transfers in)
  (excluding soft-deleted rows).
- **Budget progress** = spent in category for month / `limit_minor`.
- **Investment units / average cost** = weighted-average method over `investment_transactions`.
