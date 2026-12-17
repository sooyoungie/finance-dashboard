import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { AccountsApi } from '../../core/api/accounts.api';
import {
  Account,
  CashflowPoint,
  CategoryTotal,
  Forecast,
  Insights,
  Summary,
  Transaction,
} from '../../core/api/api.models';
import { ReportsApi } from '../../core/api/reports.api';
import { TransactionsApi } from '../../core/api/transactions.api';
import { ThemeService } from '../../core/theme/theme.service';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { PageState } from '../../shared/page-state';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);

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
    RouterLink,
    MatCardModule,
    MatIconModule,
    NgxEchartsDirective,
    CurrencyMinorPipe,
    PageState,
  ],
  template: `
    <section class="hero">
      <div class="hero-main">
        <div class="hero-top">
          <span class="hero-label">Total balance</span>
          <span class="hero-month">{{ monthName }}</span>
        </div>
        @if (booting()) {
          <strong class="hero-value hero-skeleton" aria-hidden="true"></strong>
        } @else if (broke()) {
          <strong class="hero-value hero-error">
            <mat-icon aria-hidden="true">cloud_off</mat-icon>
            Couldn't load
          </strong>
          <a class="hero-retry" role="button" tabindex="0" (click)="load()" (keyup.enter)="load()">
            Try again
          </a>
        } @else {
          <strong class="hero-value" [class.negative]="totalBalance() < 0">
            {{ totalBalance() | currencyMinor }}
          </strong>
          <span class="hero-note">
            Across {{ accounts().length }} account{{
              accounts().length === 1 ? '' : 's'
            }}
          </span>
        }
      </div>
      <dl class="hero-stats">
        @for (stat of monthStats(); track stat.label) {
          <div>
            <dt>{{ stat.label }}</dt>
            <dd [class.negative]="stat.negative">
              @if (booting()) {
                <span class="stat-skeleton" aria-hidden="true"></span>
              } @else if (broke()) {
                <span class="muted">—</span>
              } @else {
                {{ stat.value | currencyMinor }}
              }
            </dd>
          </div>
        }
      </dl>
    </section>

    <section class="grid">
      <mat-card class="wide">
        <mat-card-header>
          <mat-card-title>Cashflow</mat-card-title>
          <mat-card-subtitle>Last 6 months</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (booting()) {
            <fd-page-state kind="loading" title="Loading cashflow" rows="100,88,94,76" />
          } @else if (broke()) {
            <fd-page-state
              kind="error"
              title="Cashflow did not load"
              message="The report server did not answer, so no chart is drawn from missing data."
              (retry)="load()"
            />
          } @else {
            <div echarts [options]="barOption()" class="chart"></div>
          }
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-header>
          <mat-card-title>Spending by category</mat-card-title>
          <mat-card-subtitle>This month</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (booting()) {
            <fd-page-state kind="loading" title="Loading categories" rows="72,96,60" />
          } @else if (broke()) {
            <fd-page-state
              kind="error"
              title="Spending did not load"
              (retry)="load()"
            />
          } @else if (categoryTotals().length) {
            <div echarts [options]="pieOption()" class="chart"></div>
          } @else {
            <p class="muted">No expenses recorded this month.</p>
          }
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-header>
          <mat-card-title>Insights</mat-card-title>
          <mat-card-subtitle>Compared with last month</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (booting()) {
            <fd-page-state kind="loading" title="Loading insights" rows="60,88,72" />
          } @else if (broke()) {
            <fd-page-state kind="error" title="Insights did not load" (retry)="load()" />
          } @else {
          <div class="deltas">
            <div class="delta">
              <span>Expenses</span>
              <strong
                [class.alert]="
                  (insights()?.monthOverMonth?.expenseChangePct ?? 0) > 0
                "
              >
                {{ delta(insights()?.monthOverMonth?.expenseChangePct) }}
              </strong>
            </div>
            <div class="delta">
              <span>Income</span>
              <strong
                [class.alert]="
                  (insights()?.monthOverMonth?.incomeChangePct ?? 0) < 0
                "
              >
                {{ delta(insights()?.monthOverMonth?.incomeChangePct) }}
              </strong>
            </div>
          </div>

          @if (insights()?.topCategory; as top) {
            <p class="top-cat">
              Top category
              <strong>{{ top.categoryName }}</strong>
              <span>{{ top.currentMinor | currencyMinor }}</span>
            </p>
          }

          @if (insights()?.unusualCategories?.length) {
            <p class="label">Higher than usual</p>
            <ul class="unusual">
              @for (item of insights()!.unusualCategories; track item.categoryId) {
                <li>
                  <span class="dot" [style.background]="item.color || '#90a4ae'"></span>
                  <strong>{{ item.categoryName }}</strong>
                  <span class="meta">
                    {{ item.currentMinor | currencyMinor }} vs usual
                    {{ item.averageMinor | currencyMinor }} (+{{ item.changePct }}%)
                  </span>
                </li>
              }
            </ul>
          } @else {
            <p class="muted">No unusual spending this month.</p>
          }
          }
        </mat-card-content>
      </mat-card>

      <mat-card class="wide">
        <mat-card-header>
          <mat-card-title>Balance forecast</mat-card-title>
          <mat-card-subtitle>
            Next 6 months at
            {{ forecast()?.averageMonthlyNetMinor | currencyMinor }} / month net
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (booting()) {
            <fd-page-state kind="loading" title="Loading forecast" rows="100,92,84,92" />
          } @else if (broke()) {
            <fd-page-state kind="error" title="Forecast did not load" (retry)="load()" />
          } @else if (forecast()?.months?.length) {
            <div echarts [options]="forecastOption()" class="chart"></div>
          } @else {
            <p class="muted">
              Add a few months of transactions and the projection appears here.
            </p>
          }
        </mat-card-content>
      </mat-card>
    </section>

    <mat-card>
      <mat-card-header class="recent-head">
        <mat-card-title>Recent transactions</mat-card-title>
        <a class="view-all" routerLink="/transactions">View all</a>
      </mat-card-header>
      <mat-card-content>
        <ul class="recent">
          @if (booting()) {
            <li class="state-row">
              <fd-page-state kind="loading" title="Loading recent activity" rows="80,70,88" />
            </li>
          } @else if (broke()) {
            <li class="state-row">
              <fd-page-state
                kind="error"
                title="Recent activity did not load"
                (retry)="load()"
              />
            </li>
          } @else {
          @for (tx of recent(); track tx.id) {
            <li>
              <span
                class="tx-dot"
                [style.background]="tx.category?.color || 'var(--fd-line-strong)'"
              ></span>
              <div class="tx-main">
                <strong>{{
                  tx.category?.name ||
                    (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized')
                }}</strong>
                <span class="meta">
                  {{ tx.occurredOn | date: 'mediumDate' }} · {{ tx.account.name }}
                </span>
              </div>
              <span class="amount" [class.income]="tx.type === 'income'">
                {{ tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : ''
                }}{{ tx.amountMinor | currencyMinor }}
              </span>
            </li>
          } @empty {
            <li class="muted">Nothing yet. Add a transaction to see it here.</li>
          }
          }
        </ul>
      </mat-card-content>
    </mat-card>
  `,
  // ECharts is provided at component level so the chart bundle stays lazy.
  providers: [provideEchartsCore({ echarts })],
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      /* Hero */
      .hero-value.hero-skeleton {
        display: block;
        width: min(320px, 74%);
        height: 3.1rem;
        margin: 6px 0 8px;
        border-radius: 8px;
        background: linear-gradient(
          90deg,
          color-mix(in srgb, var(--fd-on-pine) 12%, transparent) 0%,
          color-mix(in srgb, var(--fd-on-pine) 26%, transparent) 50%,
          color-mix(in srgb, var(--fd-on-pine) 12%, transparent) 100%
        );
        background-size: 200% 100%;
        animation: fd-hero-shimmer 1.4s ease-in-out infinite;
      }
      .hero-value.hero-error {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: clamp(1.4rem, 3vw, 2rem);
        color: var(--fd-marigold);
      }
      .hero-value.hero-error mat-icon {
        font-size: 1.4rem;
        width: 1.4rem;
        height: 1.4rem;
      }
      .hero-retry {
        display: inline-block;
        margin-top: 10px;
        padding: 6px 14px;
        border: 1px solid color-mix(in srgb, var(--fd-on-pine) 40%, transparent);
        border-radius: 999px;
        color: var(--fd-on-pine);
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
      }
      .stat-skeleton {
        display: inline-block;
        width: 72px;
        height: 1rem;
        border-radius: 5px;
        background: color-mix(in srgb, var(--fd-on-pine) 20%, transparent);
        animation: fd-hero-shimmer 1.4s ease-in-out infinite;
      }
      @keyframes fd-hero-shimmer {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .hero-value.hero-skeleton,
        .stat-skeleton {
          animation: none;
        }
      }
      .hero {
        position: relative;
        display: grid;
        grid-template-columns: 1.15fr 1fr;
        gap: 28px;
        padding: 30px 30px 34px;
        border-radius: 20px;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
        overflow: hidden;
      }
      .hero::after {
        content: '';
        position: absolute;
        left: 30px;
        right: 30px;
        bottom: 0;
        height: 9px;
        border-top: 1px solid color-mix(in srgb, var(--fd-on-pine) 20%, transparent);
        background-image: repeating-linear-gradient(
          to right,
          color-mix(in srgb, var(--fd-on-pine) 20%, transparent) 0 1px,
          transparent 1px 16px
        );
        background-size: 100% 5px;
        background-position: left top;
        background-repeat: no-repeat;
      }
      .hero-main {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
      }
      .hero-top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .hero-label {
        font-size: 0.82rem;
        color: var(--fd-on-pine-soft);
      }
      .hero-month {
        font-size: 0.75rem;
        color: var(--fd-marigold);
      }
      .hero-value {
        font-family: var(--fd-font-display);
        font-size: clamp(2.1rem, 4vw, 3.4rem);
        font-weight: 600;
        letter-spacing: -0.045em;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
      }
      .hero-value.negative {
        color: #f2b3a3;
      }
      .hero-note {
        font-size: 0.78rem;
        color: var(--fd-on-pine-soft);
      }
      .hero-stats {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 18px;
        margin: 0;
        align-content: end;
      }
      .hero-stats dt {
        font-size: 0.72rem;
        color: var(--fd-on-pine-soft);
      }
      .hero-stats dd {
        margin: 4px 0 0;
        font-size: 0.98rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .hero-stats dd.negative {
        color: #f2b3a3;
      }
      .hero-stats > div {
        padding-top: 12px;
        border-top: 1px solid color-mix(in srgb, var(--fd-on-pine) 18%, transparent);
      }

      /* Grid */
      .grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px;
      }
      .wide {
        grid-column: span 2;
      }
      .chart {
        height: 250px;
      }

      /* Insights */
      .deltas {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-bottom: 16px;
      }
      .delta {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 10px 12px;
        border: 1px solid var(--fd-line);
        border-radius: 10px;
      }
      .delta span {
        font-size: 0.72rem;
        color: var(--fd-ink-soft);
      }
      .delta strong {
        font-family: var(--fd-font-display);
        font-size: 1.15rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .delta strong.alert {
        color: var(--fd-brick);
      }
      .top-cat {
        display: flex;
        align-items: baseline;
        gap: 6px;
        margin: 0 0 6px;
        font-size: 0.82rem;
        color: var(--fd-ink-soft);
      }
      .top-cat strong {
        color: var(--fd-ink);
      }
      .top-cat span {
        margin-left: auto;
        font-variant-numeric: tabular-nums;
        color: var(--fd-ink);
        font-weight: 600;
      }
      .label {
        margin: 16px 0 4px;
        font-size: 0.76rem;
        font-weight: 600;
        color: var(--fd-ink-soft);
      }
      .unusual {
        list-style: none;
        padding: 0;
        margin: 0;
      }
      .unusual li {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        padding: 6px 0;
        font-size: 0.85rem;
      }
      .unusual .meta {
        color: var(--fd-ink-soft);
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex: none;
      }
      .muted {
        color: var(--fd-ink-soft);
      }

      /* Recent */
      .recent-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
      }
      .view-all {
        margin-right: 22px;
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--fd-ink);
        text-decoration: none;
        border-bottom: 1px solid var(--fd-line-strong);
      }
      .recent {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .recent li {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 0;
        border-bottom: 1px solid var(--fd-line);
      }
      .recent li:last-child {
        border-bottom: 0;
      }
      .tx-dot {
        width: 8px;
        height: 8px;
        border-radius: 2px;
        flex: none;
      }
      .tx-main {
        min-width: 0;
        flex: 1;
      }
      .tx-main strong {
        font-size: 0.9rem;
        font-weight: 600;
      }
      .meta {
        display: block;
        font-size: 0.75rem;
        color: var(--fd-ink-soft);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .amount {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .amount.income {
        color: var(--fd-good);
      }

      @media (max-width: 1100px) {
        .grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @media (max-width: 780px) {
        :host {
          gap: 14px;
        }
        .hero {
          grid-template-columns: 1fr;
          gap: 20px;
          padding: 22px 18px 26px;
          border-radius: 16px;
        }
        .hero::after {
          left: 18px;
          right: 18px;
        }
        .hero-value {
          font-size: clamp(2.2rem, 11vw, 2.9rem);
        }
        .hero-stats {
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }
        .hero-stats > div {
          display: block;
          padding-top: 8px;
        }
        .hero-stats dd {
          font-size: 0.86rem;
          overflow-wrap: anywhere;
        }
        .hero-label,
        .hero-note,
        .hero-month {
          font-size: 0.74rem;
        }
        .grid {
          grid-template-columns: minmax(0, 1fr);
          gap: 14px;
        }
        .wide {
          grid-column: auto;
        }
        .chart {
          height: 210px;
        }
        mat-card .mat-mdc-card-header {
          padding: 16px 16px 0;
        }
        mat-card .mat-mdc-card-content {
          padding: 12px 16px 16px;
        }
        .delta strong {
          font-size: 1rem;
        }
        .deltas {
          gap: 8px;
          margin-bottom: 12px;
        }
        .delta {
          padding: 8px 10px;
        }
        .top-cat {
          flex-wrap: wrap;
        }
        .top-cat span {
          margin-left: 0;
          flex-basis: 100%;
        }
        .unusual .meta {
          flex-basis: 100%;
          padding-left: 14px;
        }
        .recent-head {
          align-items: baseline;
        }
        .view-all {
          margin-right: 16px;
        }
        .recent li {
          gap: 10px;
          padding: 12px 0;
        }
        .recent .amount {
          font-size: 0.9rem;
          text-align: right;
          max-width: 46%;
          overflow-wrap: anywhere;
        }
      }
      /* The loading/error panel lives inside a list row; it must span the row. */
      .recent li.state-row {
        display: block;
        padding: 0;
        border-bottom: 0;
      }
      .recent li.state-row ::ng-deep .state {
        width: 100%;
      }
    `,
  ],
})
export class Dashboard {
  private readonly reports = inject(ReportsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly txApi = inject(TransactionsApi);
  private readonly theme = inject(ThemeService);

  readonly summary = signal<Summary | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly categoryTotals = signal<CategoryTotal[]>([]);
  readonly cashflow = signal<CashflowPoint[]>([]);
  readonly insights = signal<Insights | null>(null);
  readonly forecast = signal<Forecast | null>(null);
  readonly recent = signal<Transaction[]>([]);
  /** Nothing has answered yet: show skeletons, never Rp 0. */
  readonly booting = signal(true);
  /** Every request failed and there is nothing to show. */
  readonly broke = signal(false);

  readonly monthName = new Date().toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  readonly totalBalance = computed(() =>
    this.accounts().reduce((sum, a) => sum + Number(a.balanceMinor), 0),
  );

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

  private readonly palette = computed<ChartPalette>(() =>
    this.theme.theme() === 'dark' ? DARK_CHART : LIGHT_CHART,
  );

  readonly pieOption = computed<EChartsCoreOption>(() => {
    const p = this.palette();
    return {
      textStyle: { fontFamily: p.font, color: p.ink },
      tooltip: {
        trigger: 'item',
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
      series: [
        {
          type: 'pie',
          radius: ['50%', '72%'],
          center: ['50%', '42%'],
          itemStyle: { borderRadius: 4, borderColor: p.paper, borderWidth: 2 },
          label: { show: false },
          data: this.categoryTotals().map((c) => ({
            name: c.categoryName,
            value: Number(c.totalMinor),
            itemStyle: c.color ? { color: c.color } : undefined,
          })),
        },
      ],
    };
  });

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

  constructor() {
    this.load();
  }

  /**
   * Loads the dashboard. Each request is independent, so one failing endpoint
   * must not blank the whole page; the page only shows its error state when
   * every request failed or nothing has arrived at all.
   */
  load(): void {
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), 1)
      .toISOString()
      .slice(0, 10);
    const to = new Date(today.getFullYear(), today.getMonth() + 1, 0)
      .toISOString()
      .slice(0, 10);
    const range = { from, to };

    this.booting.set(true);
    this.broke.set(false);

    let pending = 7;
    let failed = 0;
    const done = (ok: boolean) => {
      if (!ok) {
        failed += 1;
      }
      pending -= 1;
      if (pending === 0) {
        this.booting.set(false);
        this.broke.set(failed === 7);
      }
    };

    this.reports.summary(range).subscribe({
      next: (s) => {
        this.summary.set(s);
        done(true);
      },
      error: () => done(false),
    });
    this.reports.byCategory(range).subscribe({
      next: (c) => {
        this.categoryTotals.set(c);
        done(true);
      },
      error: () => done(false),
    });
    this.reports.cashflow(6).subscribe({
      next: (c) => {
        this.cashflow.set(c);
        done(true);
      },
      error: () => done(false),
    });
    this.reports.insights().subscribe({
      next: (i) => {
        this.insights.set(i);
        done(true);
      },
      error: () => done(false),
    });
    this.reports.forecast(6).subscribe({
      next: (f) => {
        this.forecast.set(f);
        done(true);
      },
      error: () => done(false),
    });
    this.accountsApi.list().subscribe({
      next: (a) => {
        this.accounts.set(a);
        done(true);
      },
      error: () => done(false),
    });
    this.txApi.list({ limit: 5 }).subscribe({
      next: (res) => {
        this.recent.set(res.items);
        done(true);
      },
      error: () => done(false),
    });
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
