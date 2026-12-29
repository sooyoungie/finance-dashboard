import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { CategoryTotal } from '../core/api/api.models';
import { ReportsApi } from '../core/api/reports.api';
import { ThemeService } from '../core/theme/theme.service';
import { CurrencyMinorPipe } from './currency-minor.pipe';

const loadCharts = () => import('../features/dashboard/dashboard-charts');

export function localMonth(date = new Date()) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
}

export function monthBounds(month: string) {
  const [year, number] = month.split('-').map(Number);
  return { from: month + '-01', to: month + '-' + new Date(year, number, 0).getDate() };
}

@Component({
  imports: [CurrencyMinorPipe, RouterLink, DatePipe, NgxEchartsDirective],
  selector: 'app-spending',
  providers: [provideEchartsCore({ echarts: loadCharts })],
  template: `
    <section>
      <header>
        <h2>Spending</h2>
        <a routerLink="/transactions" [queryParams]="query()"
          >All expenses <span aria-hidden="true">›</span></a
        >
      </header>
      @if (error()) {
        <button type="button" (click)="retry.update(increment)">
          Spending unavailable. Try again
        </button>
      } @else if (loading()) {
        <p role="status">Loading spending…</p>
      } @else if (rows().length) {
        @if (rows().length > 1) {
          <div class="ring-wrap">
            <div echarts [options]="pieOption()" class="chart" aria-hidden="true"></div>
            <div class="ring-center">
              @let amount = total() | currencyMinor;
              {{ range().from | date: 'MMMM' }}
              <b [style.--characters]="amount.length">{{ amount }}</b>
            </div>
          </div>
        }
        <div class="cat-rows">
          @for (row of segments(); track row.categoryId) {
            <a routerLink="/transactions" [queryParams]="row.query">
              <i [style.background-color]="row.tint"></i>
              {{ row.categoryName }}
              <b>{{ row.totalMinor | currencyMinor }}</b>
            </a>
          }
        </div>
        @if (rows().length === 1) {
          <small
            >{{ range().from | date: 'MMMM y' }} · The ring appears once two categories have
            spending.</small
          >
        }
      } @else {
        <p>No expenses recorded for {{ range().from | date: 'MMMM y' }}.</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      container-type: inline-size;
    }
    section {
      background: var(--fd-surface);
      border: 1px solid var(--fd-line);
      border-radius: 21px;
      padding: 21px 24px;
      overflow-wrap: anywhere;
    }
    header,
    a {
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: 44px;
    }
    header {
      justify-content: space-between;
      margin: -7px 0 10px;
      flex-wrap: wrap;
    }
    h2 {
      font: 650 22px/1.2 var(--fd-font-display);
      margin: 0;
      letter-spacing: -0.035em;
    }
    a {
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
    }
    a:hover {
      text-decoration: underline;
    }
    header span {
      font-size: 19px;
    }
    .ring-wrap {
      position: relative;
      width: min(240px, 100%);
      margin: 4px auto 12px;
    }
    .chart {
      width: 100%;
      height: 232px;
    }
    .ring-center {
      position: absolute;
      inset: 0;
      display: grid;
      place-content: center;
      text-align: center;
      font-size: 13px;
      color: var(--fd-ink-soft);
      pointer-events: none;
    }
    .ring-center b {
      /* Reserve breathing room inside the ring for long IDR amounts. */
      font: 650 clamp(12px, calc(244px / var(--characters)), 20px) / 1.25 var(--fd-font-display);
      color: var(--fd-ink);
      margin-top: 3px;
      letter-spacing: -0.035em;
    }
    .cat-rows b {
      font: 650 15px/1.25 var(--fd-font-display);
      margin-left: auto;
      text-align: right;
    }
    .cat-rows a {
      color: inherit;
    }
    .cat-rows a + a {
      border-top: 1px solid var(--fd-line);
    }
    i {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex: none;
    }
    small,
    p {
      color: var(--fd-ink-soft);
    }
    @container (max-width:500px) {
      section {
        padding: 16px;
      }
      h2 {
        font-size: 20px;
      }
    }
  `,
})
export class Spending {
  // Overview supplies the report it already fetched. Other views request the
  // full month independently of the current ledger page or budget limits.
  readonly totals = input<CategoryTotal[]>();
  readonly month = input(localMonth());
  readonly revision = input(0);
  readonly range = computed(() => monthBounds(this.month()));
  readonly query = computed(() => ({ ...this.range(), type: 'expense' }));
  private readonly reports = inject(ReportsApi);
  private readonly data = signal<CategoryTotal[]>([]);
  readonly error = signal(false);
  readonly loading = signal(false);
  readonly retry = signal(0);
  readonly increment = (n: number) => n + 1;
  readonly rows = computed(() =>
    (this.totals() ?? this.data())
      .filter((row) => Number(row.totalMinor) > 0)
      .sort((a, b) => Number(b.totalMinor) - Number(a.totalMinor)),
  );
  readonly total = computed(() =>
    this.rows().reduce((sum, row) => sum + Number(row.totalMinor), 0),
  );
  readonly segments = computed(() => {
    const palette = ['#397554', '#e5a02a', '#d16d4e', '#598aab', '#9984b8'];
    return this.rows().map((row, i) => ({
      ...row,
      tint: row.color || palette[i % palette.length],
      query: { ...this.query(), categoryId: row.categoryId },
    }));
  });

  private readonly theme = inject(ThemeService);
  private readonly currency = new CurrencyMinorPipe();

  readonly pieOption = computed<EChartsCoreOption>(() => {
    const dark = this.theme.theme() === 'dark';
    const surface = dark ? '#1b271e' : '#fffdf6';
    const ink = dark ? '#e9e6d8' : '#192e23';
    return {
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: ink,
        borderWidth: 0,
        textStyle: { color: surface, fontFamily: 'Instrument Sans, sans-serif' },
        valueFormatter: (value: unknown) => this.currency.transform(Number(value)),
      },
      series: [
        {
          type: 'pie',
          radius: ['62%', '88%'],
          center: ['50%', '50%'],
          itemStyle: { borderRadius: 4, borderColor: surface, borderWidth: 2 },
          label: { show: false },
          data: this.segments().map((row) => ({
            name: row.categoryName,
            value: Number(row.totalMinor),
            itemStyle: { color: row.tint },
          })),
        },
      ],
    };
  });

  constructor() {
    effect((cleanup) => {
      if (this.totals() !== undefined) return;
      this.retry();
      this.revision();
      this.error.set(false);
      this.loading.set(true);
      const request = this.reports.byCategory(this.range()).subscribe({
        next: (rows) => {
          this.data.set(rows);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
      cleanup(() => request.unsubscribe());
    });
  }
}
