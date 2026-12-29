import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { Subscription as RequestGroup } from 'rxjs';
import { Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { AccountsApi } from '../../core/api/accounts.api';
import { BudgetsApi } from '../../core/api/budgets.api';
import { GoalsApi } from '../../core/api/goals.api';
import {
  Account,
  Budget,
  CashflowPoint,
  CategoryTotal,
  Forecast,
  Goal,
  Insights,
  Subscription,
  Summary,
  Transaction,
} from '../../core/api/api.models';
import { SubscriptionsApi } from '../../core/api/subscriptions.api';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { ReportsApi } from '../../core/api/reports.api';
import { TransactionsApi } from '../../core/api/transactions.api';
import { ThemeService } from '../../core/theme/theme.service';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { PageState } from '../../shared/page-state';
import { SetupChecklist } from '../../shared/setup-checklist';
import { Spending, localMonth, monthBounds } from '../../shared/spending';

/**
 * ECharts is a large module (bar, line plus canvas renderer). Keeping the
 * import here means the browser fetches and evaluates it only once a chart is
 * actually about to be drawn, after the headline and hero have painted.
 */
const loadCharts = () => import('./dashboard-charts');

interface ChartPalette {
  ink: string;
  soft: string;
  line: string;
  pine: string;
  sage: string;
  marigold: string;
  brick: string;
  paper: string;
  font: string;
}

const LIGHT_CHART: ChartPalette = {
  ink: '#1d241d',
  soft: '#5f665c',
  line: '#d9d4c6',
  pine: '#17382a',
  sage: '#8fb59a',
  marigold: '#d9a441',
  brick: '#a6432f',
  paper: '#fbf9f3',
  font: 'Instrument Sans, sans-serif',
};

const DARK_CHART: ChartPalette = {
  ink: '#e9e6d8',
  soft: '#a2aa9e',
  line: '#2b332a',
  pine: '#a8cdb2',
  sage: '#9fc9ac',
  marigold: '#e6b45c',
  brick: '#e07a5f',
  paper: '#161b15',
  font: 'Instrument Sans, sans-serif',
};

@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    MatCardModule,
    MatIconModule,
    NgxEchartsDirective,
    CurrencyMinorPipe,
    PageState,
    SetupChecklist,
    Spending,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  // The chart runtime is a function returning an import(): ngx-echarts awaits
  // it before calling init, so nothing from ECharts sits in this chunk.
  providers: [provideEchartsCore({ echarts: loadCharts })],
})
export class Dashboard implements OnDestroy {
  private readonly reports = inject(ReportsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly txApi = inject(TransactionsApi);
  private readonly budgetsApi = inject(BudgetsApi);
  private readonly goalsApi = inject(GoalsApi);
  private readonly subscriptionsApi = inject(SubscriptionsApi);
  private readonly theme = inject(ThemeService);
  private readonly actions = inject(PageActions);
  private readonly router = inject(Router);
  readonly onboarding = inject(Onboarding);

  readonly summary = signal<Summary | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly categoryTotals = signal<CategoryTotal[]>([]);
  readonly cashflow = signal<CashflowPoint[]>([]);
  readonly hasFlow = (point: CashflowPoint) =>
    Number(point.incomeMinor) > 0 || Number(point.expenseMinor) > 0;
  readonly insights = signal<Insights | null>(null);
  readonly forecast = signal<Forecast | null>(null);
  readonly recent = signal<Transaction[]>([]);
  readonly budgets = signal<Budget[]>([]);
  readonly goals = signal<Goal[]>([]);
  readonly subscriptions = signal<Subscription[]>([]);
  /**
   * One flag per request, not one for the whole page. A single dead endpoint
   * used to leave every other card showing empty-state copy with no retry,
   * because the page only went into its error state when all requests failed.
   */
  readonly failed = {
    summary: false,
    accounts: false,
    categories: false,
    cashflow: false,
    insights: false,
    forecast: false,
    recent: false,
    budgets: false,
    goals: false,
    subscriptions: false,
  };
  /**
   * One "still waiting" flag per request, the mirror of `failed`. Cards and the
   * hero use these so each area stops skeletoning as soon as its own answer
   * lands instead of waiting for the slowest request.
   */
  readonly loading = signal({
    summary: true,
    accounts: true,
    categories: true,
    cashflow: true,
    insights: true,
    forecast: true,
    recent: true,
    budgets: true,
    goals: true,
    subscriptions: true,
  });

  /** Nothing has answered yet: show skeletons, never Rp 0. */
  readonly booting = signal(true);
  /** Every request failed and there is nothing to show. */
  readonly broke = signal(false);

  readonly strokes = Array.from({ length: 36 }, (_, i) => i);
  readonly accountTypes = {
    bank: 'Bank',
    cash: 'Cash',
    ewallet: 'E-wallet',
    credit_card: 'Credit card',
    investment: 'Investment',
  };
  readonly reportsOpen = signal(false);
  readonly absolute = Math.abs;
  readonly clamp = (n: number) => Math.max(0, Math.min(100, n));
  readonly compact = computed(
    () =>
      this.noAccounts() ||
      (this.accounts().length === 1 &&
        this.recent().length <= 1 &&
        this.spendCategories().length < 2),
  );
  readonly firstExpense = computed(() => {
    const entry = this.recent()[0];
    // A date-only API value can also be serialized as midnight UTC.
    const day = entry?.occurredOn?.slice(0, 10);
    return (
      this.compact() &&
      entry?.type === 'expense' &&
      day >= this.monthRange.from &&
      day <= this.monthRange.to
    );
  });
  readonly hasSide = computed(() => {
    const loading = this.loading();
    return (
      !this.compact() ||
      this.agenda().length > 0 ||
      this.budgets().length > 0 ||
      this.overdrawn().length > 0 ||
      (!loading.budgets && this.failed.budgets) ||
      (!loading.subscriptions && this.failed.subscriptions)
    );
  });
  readonly featuredBudget = computed(
    () =>
      this.watchedBudgets()[0] ??
      [...this.budgets()].sort((a, b) => b.percentUsed - a.percentUsed)[0],
  );

  frequency(s: Subscription): string {
    if (s.interval > 1) {
      const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[s.frequency];
      return 'Every ' + s.interval + ' ' + unit + 's';
    }
    return s.frequency.charAt(0).toUpperCase() + s.frequency.slice(1);
  }

  txIcon(tx: Transaction): string {
    return tx.type === 'income' ? 'trending_up' : 'receipt_long';
  }

  /** The "Needs a look" card is only as complete as its three sources. */
  readonly attentionPending = computed(
    () => this.loading().budgets || this.loading().subscriptions || this.loading().accounts,
  );

  readonly noAccounts = computed(
    () => !this.loading().accounts && !this.failed.accounts && !this.accounts().length,
  );
  monthRange = { from: '', to: '' };

  readonly totalBalance = computed(() =>
    this.accounts().reduce((sum, a) => sum + Number(a.balanceMinor), 0),
  );

  /** Every account in the red, for the needs-a-look list. */
  readonly overdrawn = computed(() => this.accounts().filter((a) => Number(a.balanceMinor) < 0));

  /** Budgets that are over or close to their limit, most used first. */
  readonly watchedBudgets = computed(() =>
    [...this.budgets()]
      .filter((b) => b.percentUsed >= 60)
      .sort((a, b) => b.percentUsed - a.percentUsed)
      .slice(0, 3),
  );

  /** Subscriptions charged in the next 7 days, soonest first. */
  readonly upcomingBills = computed(() =>
    [...this.subscriptions()]
      .filter((s) => s.isActive && s.daysUntil >= 0 && s.daysUntil <= 7)
      .sort((a, b) => a.daysUntil - b.daysUntil),
  );

  /** The same bills, for the agenda card. */
  readonly agenda = this.upcomingBills;
  readonly billDay = signal('');
  readonly billDates = computed(() => [...new Set(this.agenda().map((s) => s.nextPaymentOn))]);
  readonly visibleBills = computed(() =>
    this.agenda().filter((s) => !this.billDay() || s.nextPaymentOn === this.billDay()),
  );

  /** First three accounts for the stacked preview; the rest live on /accounts. */
  readonly previewAccounts = computed(() => this.accounts().slice(0, 3));

  readonly hiddenAccountCount = computed(() => Math.max(0, this.accounts().length - 3));

  /** Categories with spending this month, largest first, for the ring and rows. */
  readonly spendCategories = computed(() =>
    [...this.categoryTotals()]
      .filter((c) => Number(c.totalMinor) > 0)
      .sort((a, b) => Number(b.totalMinor) - Number(a.totalMinor)),
  );

  readonly needsLook = computed(
    () => this.watchedBudgets().length + this.upcomingBills().length + this.overdrawn().length,
  );

  /**
   * The count under "Needs a look". While the card is still checking it must
   * not claim there is nothing to do, and if a source failed it can only
   * give a lower bound.
   */
  readonly attentionSubtitle = computed(() => {
    if (this.attentionPending()) {
      return 'Checking what needs you';
    }
    const n = this.needsLook();
    const partial = this.failed.budgets || this.failed.subscriptions || this.failed.accounts;
    if (partial) {
      return n === 0 ? 'Could not check everything' : `At least ${n} thing${n === 1 ? '' : 's'}`;
    }
    return n === 0 ? 'Nothing needs you right now' : `${n} thing${n === 1 ? '' : 's'}`;
  });

  readonly monthStats = computed(() => {
    const s = this.summary();
    return [
      { label: 'Income', value: s?.incomeMinor ?? 0, negative: false },
      { label: 'Expenses', value: s?.expenseMinor ?? 0, negative: false },
      {
        label: 'Net',
        value: s?.netMinor ?? 0,
        negative: Number(s?.netMinor ?? 0) < 0,
      },
    ];
  });

  /** Full-rupiah grouping, used where the pipe would add a currency symbol. */
  fmt(minor: number): string {
    // IDR has no fractional unit, so the smallest unit is the rupiah itself.
    return new Intl.NumberFormat('id-ID').format(Math.round(minor));
  }

  /** Numeric view of a string|number API amount, for comparisons in templates. */
  num(value: string | number | null | undefined): number {
    return Number(value ?? 0);
  }

  private readonly palette = computed<ChartPalette>(() =>
    this.theme.theme() === 'dark' ? DARK_CHART : LIGHT_CHART,
  );

  readonly barOption = computed<EChartsCoreOption>(() => {
    const p = this.palette();
    const points = this.cashflow();
    return {
      textStyle: { fontFamily: p.font, color: p.ink },
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.pine,
        borderWidth: 0,
        textStyle: { color: '#f4f0e3', fontFamily: p.font },
      },
      legend: {
        bottom: 0,
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: p.soft, fontFamily: p.font, fontSize: 11 },
      },
      grid: {
        left: 4,
        right: 8,
        top: 12,
        bottom: 32,
        outerBoundsMode: 'same',
        outerBoundsContain: 'axisLabel',
      },
      xAxis: {
        type: 'category',
        data: points.map((point) => point.month),
        axisLine: { lineStyle: { color: p.line } },
        axisTick: { show: false },
        axisLabel: { color: p.soft, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: p.line, type: 'dashed' } },
        axisLabel: {
          color: p.soft,
          fontSize: 11,
          formatter: (v: number) => this.short(v),
        },
      },
      series: [
        {
          name: 'Income',
          type: 'bar',
          barWidth: 10,
          itemStyle: { color: p.pine, borderRadius: [3, 3, 0, 0] },
          data: points.map((point) => Number(point.incomeMinor)),
        },
        {
          name: 'Expense',
          type: 'bar',
          barWidth: 10,
          itemStyle: { color: p.brick, borderRadius: [3, 3, 0, 0] },
          data: points.map((point) => Number(point.expenseMinor)),
        },
      ],
    };
  });

  readonly forecastOption = computed<EChartsCoreOption>(() => {
    const p = this.palette();
    const f = this.forecast();
    const months = f?.months ?? [];
    const start = f ? [Number(f.currentBalanceMinor)] : [];
    return {
      textStyle: { fontFamily: p.font, color: p.ink },
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.pine,
        borderWidth: 0,
        textStyle: { color: '#f4f0e3', fontFamily: p.font },
      },
      grid: {
        left: 4,
        right: 8,
        top: 16,
        bottom: 24,
        outerBoundsMode: 'same',
        outerBoundsContain: 'axisLabel',
      },
      xAxis: {
        type: 'category',
        data: ['Now', ...months.map((m) => m.month)],
        axisLine: { lineStyle: { color: p.line } },
        axisTick: { show: false },
        axisLabel: { color: p.soft, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: p.line, type: 'dashed' } },
        axisLabel: {
          color: p.soft,
          fontSize: 11,
          formatter: (v: number) => this.short(v),
        },
      },
      series: [
        {
          name: 'Projected balance',
          type: 'line',
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { color: p.marigold, width: 2 },
          itemStyle: { color: p.marigold },
          areaStyle: { color: p.marigold, opacity: 0.08 },
          data: [...start, ...months.map((m) => Number(m.projectedBalanceMinor))],
        },
      ],
    };
  });

  private requests = new RequestGroup();

  constructor() {
    this.load();
  }

  /** The head action adds a transaction, or opens account setup while none exists. */
  private setAddAction(canAddTransaction: boolean): void {
    this.actions.set({
      hideInHeader: !canAddTransaction,
      label: canAddTransaction ? 'Add transaction' : 'Add an account',
      icon: 'add',
      run: () => {
        void this.router.navigate([canAddTransaction ? '/transactions' : '/accounts'], {
          queryParams: { add: 1 },
        });
      },
    });
  }

  ngOnDestroy(): void {
    this.requests.unsubscribe();
    this.actions.clear();
  }

  /**
   * Loads the dashboard. Each request is independent, so one failing endpoint
   * must not blank the whole page. A failed card keeps the last good value
   * on screen marked stale and offers a retry; the page-wide error state is
   * only for the case where nothing arrived at all.
   */
  load(): void {
    this.requests.unsubscribe();
    this.requests = new RequestGroup();
    const range = monthBounds(localMonth());
    this.monthRange = range;

    this.actions.clear();
    this.booting.set(true);
    this.broke.set(false);
    this.loading.set({
      summary: true,
      accounts: true,
      categories: true,
      cashflow: true,
      insights: true,
      forecast: true,
      recent: true,
      budgets: true,
      goals: true,
      subscriptions: true,
    });
    for (const key of Object.keys(this.failed) as (keyof Dashboard['failed'])[]) {
      this.failed[key] = false;
    }

    let pending = 10;
    const done = (ok: boolean, key: keyof Dashboard['failed']) => {
      this.failed[key] = !ok;
      this.loading.update((s) => ({ ...s, [key]: false }));
      pending -= 1;
      if (pending === 0) {
        this.booting.set(false);
        this.broke.set(Object.values(this.failed).every(Boolean));
      }
    };

    this.requests.add(
      this.reports.summary(range).subscribe({
        next: (s) => {
          this.summary.set(s);
          done(true, 'summary');
        },
        error: () => done(false, 'summary'),
      }),
    );
    this.requests.add(
      this.reports.byCategory(range).subscribe({
        next: (c) => {
          this.categoryTotals.set(c);
          done(true, 'categories');
        },
        error: () => done(false, 'categories'),
      }),
    );
    this.requests.add(
      this.reports.cashflow(6).subscribe({
        next: (c) => {
          this.cashflow.set(c);
          done(true, 'cashflow');
        },
        error: () => done(false, 'cashflow'),
      }),
    );
    this.requests.add(
      this.reports.insights().subscribe({
        next: (i) => {
          this.insights.set(i);
          done(true, 'insights');
        },
        error: () => done(false, 'insights'),
      }),
    );
    this.requests.add(
      this.reports.forecast(6).subscribe({
        next: (f) => {
          this.forecast.set(f);
          done(true, 'forecast');
        },
        error: () => done(false, 'forecast'),
      }),
    );
    this.requests.add(
      this.accountsApi.list().subscribe({
        next: (a) => {
          this.accounts.set(a);
          // A new user has no account yet. Adding a transaction cannot work
          // until one exists, so the head action opens account setup instead.
          this.setAddAction(a.length > 0);
          done(true, 'accounts');
        },
        error: () => done(false, 'accounts'),
      }),
    );
    this.requests.add(
      this.txApi.list({ limit: 5 }).subscribe({
        next: (res) => {
          this.recent.set(res.items ?? []);
          done(true, 'recent');
        },
        error: () => done(false, 'recent'),
      }),
    );
    this.requests.add(
      this.budgetsApi.list(range.from.slice(0, 7)).subscribe({
        next: (b) => {
          this.budgets.set(b);
          done(true, 'budgets');
        },
        error: () => done(false, 'budgets'),
      }),
    );
    this.requests.add(
      this.goalsApi.list().subscribe({
        next: (g) => {
          this.goals.set(g);
          done(true, 'goals');
        },
        error: () => done(false, 'goals'),
      }),
    );
    // The setup step also needs subscriptions outside this week's window.
    this.requests.add(
      this.subscriptionsApi.list().subscribe({
        next: (s) => {
          this.subscriptions.set(s);
          if (!this.billDates().includes(this.billDay())) this.billDay.set('');
          done(true, 'subscriptions');
        },
        error: () => done(false, 'subscriptions'),
      }),
    );
  }

  delta(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return 'no previous month';
    }
    return `${value > 0 ? '+' : ''}${value}%`;
  }

  private short(value: number): string {
    if (Math.abs(value) >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1)}jt`;
    }
    if (Math.abs(value) >= 1_000) {
      return `${(value / 1_000).toFixed(0)}rb`;
    }
    return String(value);
  }
}
