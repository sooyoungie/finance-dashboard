import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueryReportDto } from './dto/query-report.dto.js';

interface SummaryRow {
  income_minor: bigint | string | null;
  expense_minor: bigint | string | null;
}

interface CategoryRow {
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  total_minor: bigint | string;
}

interface MonthRow {
  month: Date | string;
  income_minor: bigint | string;
  expense_minor: bigint | string;
}

interface SpendRow {
  category_id: string;
  category_name: string;
  category_color: string | null;
  current_minor: bigint | string;
  prior_minor: bigint | string;
}

interface BalanceRow {
  balance_minor: bigint | string;
}

interface RecurringRow {
  id: string;
  template_type: string;
  template_amount_minor: bigint | string;
  template_note: string | null;
  next_run_on: Date | string;
  category_name: string | null;
}

const n = (v: bigint | string | null | undefined): bigint => BigInt(v ?? 0);

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Monthly status. Transfers are excluded so moving money between your own
   * accounts is never counted as income or expense.
   */
  async summary(userId: string, query: QueryReportDto) {
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    const accountId = query.accountId ?? null;

    const rows = await this.prisma.$queryRaw<SummaryRow[]>`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income'  THEN amount_minor END), 0) AS income_minor,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor END), 0) AS expense_minor
      FROM transactions
      WHERE user_id = ${userId}::uuid
        AND deleted_at IS NULL
        AND type <> 'transfer'
        AND (${from}::date IS NULL OR occurred_on >= ${from}::date)
        AND (${to}::date IS NULL OR occurred_on <= ${to}::date)
        AND (${accountId}::uuid IS NULL OR account_id = ${accountId}::uuid)
    `;

    const incomeMinor = n(rows[0]?.income_minor);
    const expenseMinor = n(rows[0]?.expense_minor);
    return {
      incomeMinor,
      expenseMinor,
      netMinor: incomeMinor - expenseMinor,
      from: query.from ?? null,
      to: query.to ?? null,
    };
  }

  /** Expense (or income) totals grouped by category for the period. */
  async byCategory(userId: string, query: QueryReportDto) {
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    const accountId = query.accountId ?? null;

    const rows = await this.prisma.$queryRaw<CategoryRow[]>`
      SELECT c.id AS category_id, c.name AS category_name, c.color AS category_color,
             SUM(t.amount_minor) AS total_minor
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ${userId}::uuid
        AND t.deleted_at IS NULL
        AND t.type = 'expense'
        AND (${from}::date IS NULL OR t.occurred_on >= ${from}::date)
        AND (${to}::date IS NULL OR t.occurred_on <= ${to}::date)
        AND (${accountId}::uuid IS NULL OR t.account_id = ${accountId}::uuid)
      GROUP BY c.id, c.name, c.color
      ORDER BY total_minor DESC
    `;

    return rows.map((r) => ({
      categoryId: r.category_id,
      categoryName: r.category_name ?? 'Uncategorized',
      color: r.category_color,
      totalMinor: n(r.total_minor),
    }));
  }

  /** Income and expense per month for the last `months` months (default 6). */
  async cashflow(userId: string, months = 6) {
    const rows = await this.prisma.$queryRaw<MonthRow[]>`
      SELECT date_trunc('month', occurred_on)::date AS month,
             COALESCE(SUM(CASE WHEN type = 'income'  THEN amount_minor END), 0) AS income_minor,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor END), 0) AS expense_minor
      FROM transactions
      WHERE user_id = ${userId}::uuid
        AND deleted_at IS NULL
        AND type <> 'transfer'
        AND occurred_on >= date_trunc('month', now()) - (${months - 1} || ' months')::interval
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    // Fill gaps so the chart always has one point per month.
    const byMonth = new Map<string, MonthRow>();
    for (const r of rows) {
      byMonth.set(this.monthKey(r.month), r);
    }
    const now = new Date();
    const result: { month: string; incomeMinor: bigint; expenseMinor: bigint }[] = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = d.toISOString().slice(0, 7);
      const row = byMonth.get(key);
      result.push({
        month: key,
        incomeMinor: n(row?.income_minor),
        expenseMinor: n(row?.expense_minor),
      });
    }
    return result;
  }

  private monthKey(value: Date | string): string {
    const d = value instanceof Date ? value : new Date(value);
    return d.toISOString().slice(0, 7);
  }

  /**
   * Projects the next months from the average of the last three complete
   * months, starting at today's total balance. Also lists recurring rules due
   * within 30 days so the projection is explainable.
   */
  async forecast(userId: string, months = 6) {
    const history = await this.prisma.$queryRaw<MonthRow[]>`
      SELECT date_trunc('month', occurred_on)::date AS month,
             COALESCE(SUM(CASE WHEN type = 'income'  THEN amount_minor END), 0) AS income_minor,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor END), 0) AS expense_minor
      FROM transactions
      WHERE user_id = ${userId}::uuid
        AND deleted_at IS NULL
        AND type <> 'transfer'
        AND occurred_on >= date_trunc('month', now()) - interval '3 months'
        AND occurred_on < date_trunc('month', now())
      GROUP BY 1
    `;

    const balanceRows = await this.prisma.$queryRaw<BalanceRow[]>`
      SELECT COALESCE(SUM(a.opening_balance_minor + COALESCE(b.delta, 0)), 0) AS balance_minor
      FROM accounts a
      LEFT JOIN (
        SELECT account_id AS id,
               SUM(CASE WHEN type = 'income'  THEN amount_minor
                        WHEN type = 'expense' THEN -amount_minor
                        ELSE 0 END) AS delta
        FROM transactions
        WHERE user_id = ${userId}::uuid AND deleted_at IS NULL
        GROUP BY account_id
        UNION ALL
        SELECT to_account_id AS id, SUM(amount_minor) AS delta
        FROM transactions
        WHERE user_id = ${userId}::uuid AND deleted_at IS NULL AND type = 'transfer' AND to_account_id IS NOT NULL
        GROUP BY to_account_id
      ) b ON b.id = a.id
      WHERE a.user_id = ${userId}::uuid AND a.deleted_at IS NULL
    `;

    const currentBalance = n(balanceRows[0]?.balance_minor);
    const divisor = 3n;
    const avgIncome =
      history.reduce((s, r) => s + n(r.income_minor), 0n) / divisor;
    const avgExpense =
      history.reduce((s, r) => s + n(r.expense_minor), 0n) / divisor;
    const avgNet = avgIncome - avgExpense;

    const now = new Date();
    let running = currentBalance;
    const projection: {
      month: string;
      projectedBalanceMinor: bigint;
      projectedIncomeMinor: bigint;
      projectedExpenseMinor: bigint;
    }[] = [];
    for (let i = 1; i <= months; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
      running += avgNet;
      projection.push({
        month: d.toISOString().slice(0, 7),
        projectedBalanceMinor: running,
        projectedIncomeMinor: avgIncome,
        projectedExpenseMinor: avgExpense,
      });
    }

    const recurring = await this.prisma.$queryRaw<RecurringRow[]>`
      SELECT r.id, r.template_type, r.template_amount_minor, r.template_note, r.next_run_on,
             c.name AS category_name
      FROM recurring_rules r
      LEFT JOIN categories c ON c.id = r.template_category_id
      WHERE r.user_id = ${userId}::uuid
        AND r.is_active = true
        AND r.next_run_on <= now()::date + interval '30 days'
      ORDER BY r.next_run_on ASC
    `;

    return {
      currentBalanceMinor: currentBalance,
      averageMonthlyIncomeMinor: avgIncome,
      averageMonthlyExpenseMinor: avgExpense,
      averageMonthlyNetMinor: avgNet,
      historyMonths: history.length,
      months: projection,
      upcomingRecurring: recurring.map((r) => ({
        id: r.id,
        type: r.template_type,
        label: r.category_name ?? r.template_note ?? 'Recurring',
        amountMinor: n(r.template_amount_minor),
        nextRunOn: new Date(r.next_run_on).toISOString().slice(0, 10),
      })),
    };
  }

  /**
   * Month-over-month deltas, the top spending category and categories whose
   * spend this month is well above their own recent average.
   */
  async insights(userId: string) {
    const months = await this.prisma.$queryRaw<MonthRow[]>`
      SELECT date_trunc('month', occurred_on)::date AS month,
             COALESCE(SUM(CASE WHEN type = 'income'  THEN amount_minor END), 0) AS income_minor,
             COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_minor END), 0) AS expense_minor
      FROM transactions
      WHERE user_id = ${userId}::uuid
        AND deleted_at IS NULL
        AND type <> 'transfer'
        AND occurred_on >= date_trunc('month', now()) - interval '1 month'
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    const currentKey = new Date().toISOString().slice(0, 7);
    const current = months.find((m) => this.monthKey(m.month) === currentKey);
    const previous = months.find((m) => this.monthKey(m.month) !== currentKey);

    const pct = (now: bigint, before: bigint): number | null => {
      if (before <= 0n) {
        return null;
      }
      return Math.round((Number(now - before) / Number(before)) * 1000) / 10;
    };

    const spend = await this.prisma.$queryRaw<SpendRow[]>`
      SELECT c.id AS category_id, c.name AS category_name, c.color AS category_color,
             COALESCE(SUM(CASE WHEN date_trunc('month', t.occurred_on) = date_trunc('month', now())
                               THEN t.amount_minor ELSE 0 END), 0) AS current_minor,
             COALESCE(SUM(CASE WHEN date_trunc('month', t.occurred_on) < date_trunc('month', now())
                               THEN t.amount_minor ELSE 0 END), 0) AS prior_minor
      FROM transactions t
      JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ${userId}::uuid
        AND t.deleted_at IS NULL
        AND t.type = 'expense'
        AND t.occurred_on >= date_trunc('month', now()) - interval '3 months'
      GROUP BY c.id, c.name, c.color
    `;

    const ranked = spend
      .map((r) => ({
        categoryId: r.category_id,
        categoryName: r.category_name,
        color: r.category_color,
        currentMinor: n(r.current_minor),
        averageMinor: n(r.prior_minor) / 3n,
      }))
      .sort((a, b) => Number(b.currentMinor - a.currentMinor));

    const topCategory = ranked[0] ?? null;

    const unusualCategories = ranked
      .filter(
        (r) =>
          r.averageMinor > 0n &&
          r.currentMinor >= (r.averageMinor * 13n) / 10n &&
          r.currentMinor - r.averageMinor >= 100_000n,
      )
      .map((r) => ({
        ...r,
        changePct: Math.round(
          (Number(r.currentMinor - r.averageMinor) / Number(r.averageMinor)) * 100,
        ),
      }));

    return {
      month: currentKey,
      monthOverMonth: {
        incomeMinor: n(current?.income_minor),
        expenseMinor: n(current?.expense_minor),
        incomeChangePct: pct(n(current?.income_minor), n(previous?.income_minor)),
        expenseChangePct: pct(n(current?.expense_minor), n(previous?.expense_minor)),
      },
      topCategory,
      unusualCategories,
    };
  }
}
