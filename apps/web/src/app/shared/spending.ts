import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CategoryTotal } from '../core/api/api.models';
import { ReportsApi } from '../core/api/reports.api';
import { CurrencyMinorPipe } from './currency-minor.pipe';

export function localMonth(date = new Date()) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
}

export function monthBounds(month: string) {
  const [year, number] = month.split('-').map(Number);
  return { from: month + '-01', to: month + '-' + new Date(year, number, 0).getDate() };
}

@Component({
  imports: [CurrencyMinorPipe, RouterLink, DatePipe],
  selector: 'app-spending',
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
        <div [class.compare]="rows().length > 1">
          @if (rows().length > 1) {
            <div class="ring">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                @for (row of segments(); track row.categoryId) {
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke-width="10.5"
                    pathLength="100"
                    [attr.stroke]="row.tint"
                    [attr.stroke-dasharray]="row.arc + ' 100'"
                    [attr.stroke-dashoffset]="-row.start"
                  />
                }
              </svg>
              <div>
                {{ range().from | date: 'MMMM' }}<b>{{ total() | currencyMinor }}</b>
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
    .compare {
      display: grid;
      grid-template-columns: 42% minmax(0, 1fr);
      gap: 16px;
      align-items: center;
      margin: 4px 0;
    }
    .ring {
      position: relative;
      width: min(208px, 100%);
      margin: auto;
    }
    svg {
      display: block;
      width: 100%;
      transform: rotate(-90deg);
    }
    .ring div {
      position: absolute;
      inset: 16%;
      display: grid;
      align-content: center;
      text-align: center;
      font-size: 13px;
      color: var(--fd-ink-soft);
    }
    b {
      font: 650 15px/1.25 var(--fd-font-display);
      margin-left: auto;
      text-align: right;
    }
    .ring b {
      font-size: clamp(16px, 3.55cqi, 21px);
      color: var(--fd-ink);
      text-align: center;
      margin: 3px 0 0;
      letter-spacing: -0.035em;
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
      .compare {
        grid-template-columns: 100%;
      }
      .ring {
        width: 178px;
      }
      .ring b,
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
    let start = 0;
    return this.rows().map((row, i) => {
      const size = (100 * Number(row.totalMinor)) / this.total();
      const segment = {
        ...row,
        start,
        arc: size - Math.min(0.85, size * 0.1),
        tint: row.color || palette[i % palette.length],
        query: { ...this.query(), categoryId: row.categoryId },
      };
      start += size;
      return segment;
    });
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
