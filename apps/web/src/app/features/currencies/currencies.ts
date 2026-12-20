import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ConvertResult, CurrencyRate } from '../../core/api/api.models';
import { CurrenciesApi } from '../../core/api/currencies.api';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { friendlyError } from '../../shared/http-error';

/** Currencies pinned to the board, in reading order. */
const PINNED = [
  'USD',
  'EUR',
  'SGD',
  'JPY',
  'GBP',
  'AUD',
  'CAD',
  'CHF',
  'CNY',
  'HKD',
  'KRW',
  'THB',
];

const ZERO_DECIMAL = new Set(['IDR', 'JPY', 'KRW', 'VND', 'CLP', 'ISK']);

@Component({
  selector: 'app-currencies',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    CurrencyMinorPipe,
    MoneyInput,
    FirstHint,
  ],
  template: `
    <div class="page fx-page">
      @if (!onboarding.hasHint('currencies')) {
        <fd-first-hint (ack)="onboarding.markHint('currencies')">
          Reference rates to read the rupiah against other currencies.
        </fd-first-hint>
      }
      <section class="fx-hero">
        <div class="hero-copy">
          <p class="eyebrow">FX · IDR base</p>
          @if (usdRate(); as usd) {
            <h2 class="hero-line">1 USD <span>=</span> {{ usd | currencyMinor: 'IDR' }}</h2>
          } @else {
            <h2 class="hero-line">Your rupiah <span>rate board</span></h2>
          }
          <p class="hero-sub">
            @if (rateOf('EUR'); as eur) {
              <span>EUR <b>{{ eur | currencyMinor: 'IDR' }}</b></span>
            }
            @if (rateOf('SGD'); as sgd) {
              <span>SGD <b>{{ sgd | currencyMinor: 'IDR' }}</b></span>
            }
            @if (rateOf('JPY'); as jpy) {
              <span>JPY <b>{{ jpy | number: '1.2-2' }}</b></span>
            }
          </p>
          <p class="hero-meta">
            <mat-icon>schedule</mat-icon>
            @if (lastAsOf(); as asOf) {
              Reference rates as of {{ asOf | date: 'd MMM y' }}
            } @else {
              No reference rates stored yet
            }
            @if (currencyCount(); as count) {
              · {{ count }} currencies
            }
          </p>
        </div>
        <div class="hero-actions">
          <button
            mat-flat-button
            type="button"
            class="sync"
            [disabled]="syncing()"
            (click)="sync()"
          >
            <mat-icon [class.spinning]="syncing()">sync</mat-icon>
            {{ syncing() ? 'Updating…' : 'Update rates' }}
          </button>
          <span class="hero-hint">via frankfurter.dev</span>
        </div>
      </section>

      <div class="fx-grid">
        <mat-card class="board-card">
          <header class="card-head">
            <div>
              <h3>Rate board</h3>
              <p>Rupiah per one unit</p>
            </div>
            <span class="chip">{{ currencyCount() }} pairs</span>
          </header>

          <div class="tiles">
            @for (rate of boardRates(); track rate.currency) {
              <div class="tile">
                <span class="code">{{ rate.currency }}</span>
                <span class="num">{{ rate.rate | number: rateFormat(rate.rate) }}</span>
                <span class="date">{{ rate.asOf | date: 'd MMM' }}</span>
              </div>
            } @empty {
              <p class="empty muted">
                @if (loading()) {
                  Loading stored rates…
                } @else {
                  No rates yet. Update to pull today's reference rates.
                }
              </p>
            }
          </div>

          @if (moreRates().length) {
            <details class="more">
              <summary>Show all {{ currencyCount() }} currencies</summary>
              <div class="tiles">
                @for (rate of moreRates(); track rate.currency) {
                  <div class="tile">
                    <span class="code">{{ rate.currency }}</span>
                    <span class="num">{{ rate.rate | number: rateFormat(rate.rate) }}</span>
                    <span class="date">{{ rate.asOf | date: 'd MMM' }}</span>
                  </div>
                }
              </div>
            </details>
          }
        </mat-card>

        <mat-card class="convert-card">
          <header class="card-head">
            <div>
              <h3>Convert</h3>
              <p>At the latest reference rate</p>
            </div>
          </header>

          <div class="convert-body">
            <mat-form-field appearance="outline" class="amount">
              <mat-label>Amount in {{ convertForm.from }}</mat-label>
              <input
                matInput
                name="amount"
                fdMoney
                [commaGroup]="true"
                min="0"
                step="any"
                [(ngModel)]="convertForm.amount"
                (ngModelChange)="clearResult()"
              />
            </mat-form-field>

            <div class="pair">
              <mat-form-field appearance="outline">
                <mat-label>From</mat-label>
                <mat-select name="from" [(ngModel)]="convertForm.from" (selectionChange)="clearResult()">
                  @for (rate of rates(); track rate.currency) {
                    <mat-option [value]="rate.currency">{{ rate.currency }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <button
                mat-icon-button
                type="button"
                class="swap"
                aria-label="Swap currencies"
                (click)="swap()"
              >
                <mat-icon>swap_horiz</mat-icon>
              </button>
              <mat-form-field appearance="outline">
                <mat-label>To</mat-label>
                <mat-select name="to" [(ngModel)]="convertForm.to" (selectionChange)="clearResult()">
                  @for (rate of rates(); track rate.currency) {
                    <mat-option [value]="rate.currency">{{ rate.currency }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>

            <button
              mat-flat-button
              type="button"
              class="convert-btn"
              [disabled]="busy()"
              (click)="convert()"
            >
              <mat-icon>calculate</mat-icon>
              Convert
            </button>

            @if (result(); as r) {
              <div class="result" aria-live="polite">
                <span class="result-label">{{ r.amount | currencyMinor: r.from }} equals</span>
                <strong>{{ r.convertedAmount | currencyMinor: r.to }}</strong>
                <span class="result-label">{{ r.to }} at the reference rate</span>
              </div>
            }
          </div>
        </mat-card>
      </div>

      @if (notice()) {
        <p class="notice">{{ notice() }}</p>
      }
      @if (error()) {
        <p class="error-banner">{{ error() }}</p>
      }

      <mat-card class="manual-card">
        <details class="override">
          <summary>
            <mat-icon>tune</mat-icon>
            Manual rate override
            <mat-icon class="chevron">expand_more</mat-icon>
          </summary>
          <form class="override-form" (ngSubmit)="saveRate()">
            <mat-form-field appearance="outline" class="narrow">
              <mat-label>Currency</mat-label>
              <input
                matInput
                name="currency"
                maxlength="3"
                placeholder="USD"
                [(ngModel)]="rateForm.currency"
                (ngModelChange)="rateForm.currency = $event.toUpperCase()"
                required
              />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Rate (IDR per unit)</mat-label>
              <input
                matInput
                name="rate"
                fdMoney
                [decimals]="2"
                min="0"
                step="0.01"
                [(ngModel)]="rateForm.rate"
                required
              />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>As of</mat-label>
              <input matInput name="date" type="date" [(ngModel)]="rateForm.date" required />
            </mat-form-field>
            <div class="form-actions">
              <button mat-stroked-button type="submit" [disabled]="busy()">
                <mat-icon>save</mat-icon>
                Save rate
              </button>
            </div>
          </form>
          <p class="hint">
            Use this for a currency Frankfurter does not publish, or a rate agreed with your bank.
            IDR is always 1.
          </p>
        </details>
      </mat-card>
    </div>
  `,
  styles: [
    `
      .fx-hero {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 24px;
        padding: 26px 28px;
        border: 1px solid var(--fd-pine-deep);
        border-radius: 16px;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
      }
      .eyebrow {
        margin: 0 0 10px;
        font-size: 0.72rem;
        font-weight: 500;
        letter-spacing: 0.01em;
        color: var(--fd-marigold);
      }
      .hero-line {
        margin: 0;
        font-size: clamp(1.55rem, 3.2vw, 2.4rem);
        font-weight: 600;
        letter-spacing: -0.03em;
        line-height: 1.1;
      }
      .hero-line span {
        margin: 0 0.12em;
        color: var(--fd-marigold);
        font-weight: 400;
      }
      .hero-sub {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 18px;
        margin: 12px 0 0;
        font-size: 0.82rem;
        color: var(--fd-on-pine-soft);
      }
      .hero-sub b {
        color: var(--fd-on-pine);
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .hero-meta {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 14px 0 0;
        font-size: 0.76rem;
        color: var(--fd-on-pine-soft);
      }
      .hero-meta mat-icon {
        width: 16px;
        height: 16px;
        font-size: 16px;
      }
      .hero-actions {
        display: flex;
        flex: 0 0 auto;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
      }
      .sync {
        /* The brand book keeps marigold as an accent, never a surface. On the
           pine hero the primary button inverts to ivory with pine text, the
           same pairing the active nav item uses on the spine. */
        --mdc-filled-button-container-color: var(--fd-on-pine);
        --mdc-filled-button-label-text-color: var(--fd-pine);
        background: var(--fd-on-pine) !important;
        color: var(--fd-pine) !important;
        white-space: nowrap;
      }
      .spinning {
        animation: spin 0.9s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      /* An endless spin is a vestibular problem, not a decoration. Reduced
         motion keeps the state visible with a pulse instead. */
      @media (prefers-reduced-motion: reduce) {
        .spinning {
          animation: none;
          opacity: 0.6;
        }
      }
      .fx-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.35fr) minmax(290px, 0.85fr);
        gap: 1.25rem;
        align-items: start;
      }
      .card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 20px 22px 0;
      }
      .card-head h3 {
        margin: 0;
        font-size: 1.05rem;
        font-weight: 600;
      }
      .card-head p {
        margin: 4px 0 0;
        font-size: 0.8rem;
        color: var(--fd-ink-soft);
      }
      .chip {
        padding: 4px 10px;
        border: 1px solid var(--fd-line);
        border-radius: 999px;
        font-size: 0.74rem;
        letter-spacing: 0.01em;
        color: var(--fd-ink-soft);
        white-space: nowrap;
      }
      .tiles {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        padding: 16px 22px 20px;
      }
      /* On desktop between 901px and 1179px the two-column fx-grid squeezes
         the board to about 350-460px. Four tiles there are ~70-98px wide,
         and an amount like "19,735.79" needs 76px plus padding, so numbers
         spilled over the tile border. Two tiles per row keep every amount
         inside its card. Outside this band the board gets its full width
         (single column at 900px and below, roomy at 1180px and up). */
      @media (min-width: 901px) and (max-width: 1179px) {
        .tiles {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      .tile {
        display: grid;
        gap: 2px;
        padding: 10px 12px;
        border: 1px solid var(--fd-line);
        border-radius: 11px;
        background: color-mix(in srgb, var(--fd-surface-2) 42%, transparent);
      }
      .code {
        font-size: 0.65rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: var(--fd-ink-soft);
      }
      .num {
        min-width: 0;
        font-family: var(--fd-font-display);
        font-size: 1.05rem;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
      }
      .date {
        font-size: 0.66rem;
        color: var(--fd-ink-soft);
      }
      .empty {
        grid-column: 1 / -1;
        margin: 0;
        padding: 12px 0;
        font-size: 0.9rem;
      }
      .more {
        margin: -4px 22px 20px;
      }
      .more summary {
        display: flex;
        align-items: center;
        gap: 6px;
        width: fit-content;
        padding: 6px 0;
        font-size: 0.8rem;
        color: var(--fd-ink-soft);
        cursor: pointer;
        list-style: none;
      }
      .more summary::-webkit-details-marker {
        display: none;
      }
      .more summary::after {
        content: '';
        width: 6px;
        height: 6px;
        margin-top: -3px;
        border-right: 1.5px solid currentColor;
        border-bottom: 1.5px solid currentColor;
        transform: rotate(45deg);
        transition: transform 0.2s ease;
      }
      .more[open] summary::after {
        margin-top: 3px;
        transform: rotate(-135deg);
      }
      .more summary:hover {
        color: var(--fd-ink);
      }
      .more .tiles {
        padding: 12px 0 0;
      }
      .convert-body {
        padding: 16px 22px 22px;
      }
      .amount,
      .pair mat-form-field {
        width: 100%;
      }
      .pair {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        gap: 4px;
        align-items: center;
      }
      .swap {
        margin-top: -10px;
        color: var(--fd-ink-soft);
      }
      .convert-btn {
        width: 100%;
        height: 44px;
        margin-top: 2px;
      }
      .result {
        display: grid;
        gap: 2px;
        margin-top: 16px;
        padding: 16px 18px;
        border-radius: 12px;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
      }
      .result strong {
        font-family: var(--fd-font-display);
        font-size: 1.65rem;
        font-weight: 600;
        letter-spacing: -0.02em;
        color: var(--fd-marigold);
        font-variant-numeric: tabular-nums;
      }
      .result-label {
        font-size: 0.74rem;
        color: var(--fd-on-pine-soft);
      }
      @media (max-width: 900px) {
        .fx-grid {
          grid-template-columns: 1fr;
        }
      }
      @media (max-width: 620px) {
        .fx-hero {
          flex-direction: column;
          align-items: flex-start;
          padding: 22px;
          border-radius: 14px;
        }
        .hero-line {
          font-size: clamp(1.5rem, 7.2vw, 2rem);
          overflow-wrap: anywhere;
        }
        .hero-actions {
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          width: 100%;
        }
        .hero-actions .sync {
          flex: 1;
        }
        .hero-hint {
          font-size: 0.62rem;
        }
        .tiles {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          padding: 14px 16px 18px;
          gap: 7px;
        }
        .tile {
          padding: 9px 10px;
        }
        .num {
          font-size: 1rem;
          overflow-wrap: anywhere;
        }
        .card-head {
          padding-top: 16px;
        }
        .card-head,
        .convert-body {
          padding-left: 16px;
          padding-right: 16px;
        }
        .convert-body {
          padding-bottom: 18px;
        }
        .more {
          margin-left: 16px;
          margin-right: 16px;
        }
        .result strong {
          font-size: 1.4rem;
          overflow-wrap: anywhere;
        }
        .override-form {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
        }
        .override-form mat-form-field {
          flex: initial;
          width: 100%;
        }
        .override-form .narrow {
          flex: initial;
        }
        .override-form .form-actions {
          width: 100%;
          margin-left: 0;
        }
        .override-form .form-actions .mat-mdc-button-base {
          width: 100%;
          height: 48px;
        }
      }
    `,
  ],
})
export class Currencies {
  private readonly currenciesApi = inject(CurrenciesApi);
  readonly onboarding = inject(Onboarding);

  readonly rates = signal<CurrencyRate[]>([]);
  readonly result = signal<ConvertResult | null>(null);
  readonly loading = signal(true);
  readonly syncing = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly currencyCount = computed(
    () => this.rates().filter((rate) => rate.currency !== 'IDR').length,
  );

  readonly sortedRates = computed(() => {
    const order = new Map(PINNED.map((code, index) => [code, index]));
    return [...this.rates()]
      .filter((rate) => rate.currency !== 'IDR')
      .sort((a, b) => {
        const ai = order.get(a.currency) ?? Number.MAX_SAFE_INTEGER;
        const bi = order.get(b.currency) ?? Number.MAX_SAFE_INTEGER;
        return ai === bi ? a.currency.localeCompare(b.currency) : ai - bi;
      });
  });

  readonly boardRates = computed(() => this.sortedRates().slice(0, 12));
  readonly moreRates = computed(() => this.sortedRates().slice(12));
  readonly usdRate = computed(() => this.rateOf('USD'));
  readonly lastAsOf = computed(() => {
    const dates = this.rates()
      .filter((rate) => rate.currency !== 'IDR')
      .map((rate) => rate.asOf)
      .sort();
    return dates.at(-1) ?? null;
  });

  rateForm = {
    currency: 'USD',
    rate: null as number | null,
    date: new Date().toISOString().slice(0, 10),
  };

  convertForm = { amount: 100 as number | null, from: 'USD', to: 'IDR' };

  constructor() {
    this.load(true);
  }

  rateOf(currency: string): number | null {
    return this.rates().find((rate) => rate.currency === currency)?.rate ?? null;
  }

  /** Small rates need more decimals to stay useful. */
  rateFormat(rate: number): string {
    return rate >= 1 ? '1.0-2' : '1.2-4';
  }

  load(autoSync = false): void {
    this.loading.set(true);
    this.currenciesApi.rates().subscribe({
      next: (rates) => {
        this.rates.set(rates);
        this.loading.set(false);
        if (autoSync && this.isStale(rates)) {
          this.sync(true);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(friendlyError(err, 'Could not load stored rates.'));
      },
    });
  }

  sync(silent = false): void {
    if (this.syncing()) {
      return;
    }
    this.syncing.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.currenciesApi.sync().subscribe({
      next: (result) => {
        this.syncing.set(false);
        this.notice.set(`Updated ${result.updated} rates from ${result.source}.`);
        this.load();
      },
      error: (err) => {
        this.syncing.set(false);
        if (!silent) {
          this.error.set(
            friendlyError(err, 'Frankfurter is unreachable. Stored rates are unchanged.'),
          );
        }
      },
    });
  }

  saveRate(): void {
    const rate = Number(this.rateForm.rate);
    const currency = this.rateForm.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency) || !(rate > 0) || this.busy()) {
      this.error.set('Enter a 3-letter currency and a positive rate.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.currenciesApi.upsertRate({ currency, rate, date: this.rateForm.date }).subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set(`Stored a manual ${currency} rate.`);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(friendlyError(err, 'Could not save the rate.'));
      },
    });
  }

  convert(): void {
    const major = Number(this.convertForm.amount) || 0;
    const from = this.convertForm.from;
    const amount = Math.round(major * 10 ** this.exponent(from));
    if (amount <= 0 || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.currenciesApi.convert({ amount, from, to: this.convertForm.to }).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.result.set(result);
      },
      error: (err) => {
        this.busy.set(false);
        this.result.set(null);
        this.error.set(friendlyError(err, 'Could not convert.'));
      },
    });
  }

  swap(): void {
    const from = this.convertForm.from;
    this.convertForm.from = this.convertForm.to;
    this.convertForm.to = from;
    this.clearResult();
  }

  clearResult(): void {
    this.result.set(null);
  }

  private exponent(currency: string): number {
    return ZERO_DECIMAL.has(currency) ? 0 : 2;
  }

  private isStale(rates: CurrencyRate[]): boolean {
    const newest = rates
      .filter((rate) => rate.currency !== 'IDR')
      .map((rate) => rate.asOf)
      .sort()
      .at(-1);
    if (!newest) {
      return true;
    }
    const age = Date.now() - Date.parse(`${newest}T00:00:00Z`);
    return age > 2 * 86_400_000;
  }
}
