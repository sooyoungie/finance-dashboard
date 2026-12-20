import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountsApi } from '../../core/api/accounts.api';
import {
  Account,
  AssetType,
  Holding,
  InvestmentTransaction,
  InvestmentTxType,
  Portfolio,
} from '../../core/api/api.models';
import { InvestmentsApi } from '../../core/api/investments.api';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';

@Component({
  selector: 'app-investments',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    CurrencyMinorPipe,
    MoneyInput,
    PageState,
    FirstHint,
  ],
  template: `
    <div class="page">
      @if (!onboarding.hasHint('investments')) {
        <fd-first-hint (ack)="onboarding.markHint('investments')">
          Investments are things you hold beyond cash: gold, shares, funds.
        </fd-first-hint>
      }
      <div class="summary">
        @if (portfolioLoading()) {
          @for (i of [1, 2, 3]; track i) {
            <mat-card>
              <mat-card-content>
                <span class="label">&nbsp;</span>
                <span class="value-skeleton" aria-hidden="true"></span>
              </mat-card-content>
            </mat-card>
          }
        } @else if (portfolio()) {
        <mat-card>
          <mat-card-content>
            <span class="label">Portfolio value</span>
            <strong>{{ portfolio()!.totalValueMinor | currencyMinor }}</strong>
          </mat-card-content>
        </mat-card>
        <mat-card>
          <mat-card-content>
            <span class="label">Cost basis</span>
            <strong>{{ portfolio()!.totalCostMinor | currencyMinor }}</strong>
          </mat-card-content>
        </mat-card>
        <mat-card>
          <mat-card-content>
            <span class="label">Unrealized gain</span>
            <strong
              [class.gain]="gain(portfolio()!.totalGainMinor) > 0"
              [class.loss]="gain(portfolio()!.totalGainMinor) < 0"
            >
              {{ portfolio()!.totalGainMinor | currencyMinor }}
              @if (portfolio()!.totalGainPct !== null) {
                ({{ portfolio()!.totalGainPct }}%)
              }
            </strong>
          </mat-card-content>
        </mat-card>
        } @else {
        <mat-card>
          <mat-card-content>
            <fd-page-state
              kind="error"
              title="Could not load your holdings"
              message="The portfolio did not answer, so no value is shown rather than a misleading zero."
              (retry)="load()"
            />
          </mat-card-content>
        </mat-card>
        }
      </div>

      @if (assetFormOpen()) {
      <mat-card>
        <mat-card-header>
          <mat-card-title>Add an asset</mat-card-title>
          <mat-card-subtitle>Stock or mutual fund</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <form class="row" (ngSubmit)="createAsset()">
            <mat-form-field appearance="outline">
              <mat-label>Name</mat-label>
              <input matInput name="name" [(ngModel)]="assetForm.name" required />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Ticker / code</mat-label>
              <input matInput name="ticker" [(ngModel)]="assetForm.tickerOrCode" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Type</mat-label>
              <mat-select name="assetType" [(ngModel)]="assetForm.type">
                <mat-option value="stock">Stock</mat-option>
                <mat-option value="mutual_fund">Mutual fund</mat-option>
              </mat-select>
            </mat-form-field>
            <div class="form-actions">
              <button mat-stroked-button type="button" [disabled]="busy()" (click)="assetFormOpen.set(false)">
                Cancel
              </button>
              <button mat-flat-button type="submit" [disabled]="busy()">
                <mat-icon>add</mat-icon>
                Add asset
              </button>
            </div>
          </form>
          @if (error()) {
            <p class="error">{{ error() }}</p>
          }
        </mat-card-content>
      </mat-card>
      }

      <mat-card>
        <mat-card-header>
          <mat-card-title>Holdings</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          @if (portfolioLoading()) {
            <fd-page-state kind="loading" rows="80,62,74" />
          } @else if (portfolioError()) {
            <fd-page-state
              kind="error"
              title="Couldn't load your holdings"
              message="The server did not answer. Nothing here has changed."
              (retry)="load()"
            />
          } @else {
          @for (holding of portfolio()?.holdings ?? []; track holding.id) {
            <div class="holding">
              <div class="head">
                <strong>{{ holding.name }}</strong>
                @if (holding.tickerOrCode) {
                  <span class="ticker">{{ holding.tickerOrCode }}</span>
                }
                <span class="spacer"></span>
                <span class="value">{{ holding.marketValueMinor | currencyMinor }}</span>
              </div>
              <div class="meta">
                {{ holding.units }} units · avg cost
                {{ holding.averageCostMinor | currencyMinor }} · price
                {{ holding.latestPriceMinor | currencyMinor }}
                @if (holding.pricedOn) {
                  ({{ holding.pricedOn }})
                }
                · <span [class.gain]="gain(holding.gainMinor) > 0" [class.loss]="gain(holding.gainMinor) < 0">
                  {{ holding.gainMinor | currencyMinor }}
                  @if (holding.gainPct !== null) {
                    ({{ holding.gainPct }}%)
                  }
                </span>
              </div>

              <div class="actions">
                <form class="inline" (ngSubmit)="addPrice(holding)">
                  <mat-form-field appearance="outline" class="price">
                    <mat-label>New price</mat-label>
                    <input
                      matInput
                      fdMoney
                      inputmode="numeric"
                      min="0"
                      [name]="'price-' + holding.id"
                      [(ngModel)]="prices[holding.id]"
                    />
                  </mat-form-field>
                  <button mat-stroked-button type="submit" [disabled]="busy()">
                    <mat-icon>price_check</mat-icon>
                    Update
                  </button>
                </form>
                <button mat-icon-button aria-label="Delete asset" (click)="removeAsset(holding)">
                  <mat-icon>delete_outline</mat-icon>
                </button>
              </div>
            </div>
          } @empty {
            <p class="muted">No assets yet. Add one above.</p>
          }
          }
        </mat-card-content>
      </mat-card>

      @if ((portfolio()?.holdings?.length ?? 0) > 0) {
      <mat-card>
        <mat-card-header>
          <mat-card-title>Record a transaction</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <form class="row" (ngSubmit)="createTransaction()">
            <mat-form-field appearance="outline">
              <mat-label>Asset</mat-label>
              <mat-select name="asset" [(ngModel)]="txForm.assetId" required>
                @for (holding of portfolio()?.holdings ?? []; track holding.id) {
                  <mat-option [value]="holding.id">{{ holding.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Type</mat-label>
              <mat-select name="txType" [(ngModel)]="txForm.type">
                @for (t of txTypes; track t) {
                  <mat-option [value]="t">{{ t }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="small">
              <mat-label>Units</mat-label>
              <input matInput name="units" fdMoney [plain]="true" inputmode="decimal" min="0" [(ngModel)]="txForm.units" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Price / unit</mat-label>
              <input matInput name="price" fdMoney inputmode="numeric" min="0" [(ngModel)]="txForm.pricePerUnit" />
            </mat-form-field>
            <mat-form-field appearance="outline" class="small">
              <mat-label>Fee</mat-label>
              <input matInput name="fee" fdMoney inputmode="numeric" min="0" [(ngModel)]="txForm.fee" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Date</mat-label>
              <input matInput name="date" type="date" [(ngModel)]="txForm.occurredOn" required />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Funding account</mat-label>
              <mat-select name="funding" [(ngModel)]="txForm.fundingAccountId">
                <mat-option value="">None</mat-option>
                @for (account of accounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <div class="form-actions">
              <button mat-flat-button type="submit" [disabled]="busy()">
                <mat-icon>save</mat-icon>
                Save
              </button>
            </div>
          </form>
        </mat-card-content>
      </mat-card>
      }

      <mat-card>
        <mat-card-header>
          <mat-card-title>Investment transactions</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          @if (txError()) {
            <fd-page-state
              kind="error"
              title="Couldn't load your transactions"
              message="The server did not answer. Nothing here has changed."
              (retry)="load()"
            />
          } @else {
          @for (tx of transactions(); track tx.id) {
            <div class="tx">
              <span class="badge">{{ tx.type }}</span>
              <strong>{{ tx.asset.name }}</strong>
              <span class="spacer"></span>
              <span class="muted">{{ tx.occurredOn | date: 'mediumDate' }}</span>
              <span class="value">{{ tx.amountMinor | currencyMinor }}</span>
            </div>
          } @empty {
            <p class="muted">No investment transactions yet.</p>
          }
          }
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [
    `
      .page {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
      .summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 1rem;
      }
      .summary strong {
        display: block;
        font-size: 1.3rem;
        margin-top: 0.25rem;
      }
      .label {
        font-size: 0.78rem;
        color: var(--mat-sys-on-surface-variant);
      }
      .value-skeleton {
        display: block;
        height: 20px;
        width: 110px;
        margin-top: 8px;
        border-radius: 6px;
        background: linear-gradient(
          90deg,
          var(--fd-surface-3) 0%,
          color-mix(in srgb, var(--fd-surface-3) 55%, var(--fd-line-strong)) 50%,
          var(--fd-surface-3) 100%
        );
        background-size: 200% 100%;
        animation: fd-shimmer 1.4s ease-in-out infinite;
      }
      @keyframes fd-shimmer {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .value-skeleton {
          animation: none;
        }
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: flex-start;
      }
      .row mat-form-field {
        flex: 1 1 160px;
      }
      .row mat-form-field.small {
        flex: 0 1 110px;
      }
      .form-actions {
        display: flex;
        flex: 0 0 auto;
        align-items: center;
        gap: 0.5rem;
        margin-left: auto;
      }
      .form-actions .mat-mdc-button-base {
        height: 56px;
      }
      .holding {
        padding: 0.75rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .holding:last-child {
        border-bottom: 0;
      }
      .head {
        display: flex;
        align-items: center;
        gap: 0.6rem;
      }
      .ticker {
        font-size: 0.75rem;
        background: var(--mat-sys-surface-container-high);
        border-radius: 999px;
        padding: 0.1rem 0.55rem;
      }
      .meta {
        font-size: 0.8rem;
        color: var(--mat-sys-on-surface-variant);
        margin-top: 0.25rem;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        margin-top: 0.5rem;
      }
      .inline {
        display: flex;
        gap: 0.5rem;
        align-items: flex-start;
      }
      .inline mat-form-field.price {
        width: 160px;
      }
      .inline .mat-mdc-button-base {
        height: 56px;
      }
      .tx {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.45rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .tx:last-child {
        border-bottom: 0;
      }
      .badge {
        font-size: 0.72rem;
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);
        border-radius: 999px;
        padding: 0.1rem 0.5rem;
      }
      .spacer {
        flex: 1;
      }
      .value {
        font-variant-numeric: tabular-nums;
      }
      .gain {
        color: var(--mat-sys-tertiary);
      }
      .loss {
        color: var(--mat-sys-error);
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
      }
      .error {
        color: var(--mat-sys-error);
        margin: 0.5rem 0 0;
      }
      @media (max-width: 640px) {
        .summary {
          grid-template-columns: minmax(0, 1fr);
          gap: 0.65rem;
        }
        .summary mat-card .mat-mdc-card-content {
          padding: 14px 16px;
        }
        .summary strong {
          font-size: 1.35rem;
          font-family: var(--fd-font-display);
          font-variant-numeric: tabular-nums;
          overflow-wrap: anywhere;
        }
        .row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 0.6rem;
        }
        .row mat-form-field {
          flex: initial;
          width: 100%;
        }
        .row mat-form-field.small {
          flex: initial;
        }
        .row .form-actions {
          grid-column: 1 / -1;
          width: 100%;
        }
        .row .form-actions .mat-mdc-button-base {
          flex: 1 1 0;
          width: 100%;
          height: 48px;
        }
        .holding {
          padding: 0.85rem 0;
        }
        .head {
          flex-wrap: wrap;
          gap: 0.35rem 0.5rem;
        }
        .head strong {
          font-size: 0.95rem;
        }
        .value {
          flex-basis: 100%;
          order: 3;
          font-family: var(--fd-font-display);
          font-size: 1.1rem;
          font-weight: 600;
          overflow-wrap: anywhere;
        }
        .ticker {
          font-size: 0.66rem;
        }
        .meta {
          line-height: 1.5;
          overflow-wrap: anywhere;
        }
        .actions {
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .inline {
          flex: 1;
          min-width: 0;
        }
        .inline mat-form-field.price {
          width: auto;
          flex: 1;
          min-width: 0;
        }
        .inline .mat-mdc-button-base {
          height: 48px;
        }
        .holding .mat-mdc-icon-button {
          width: 38px;
          height: 38px;
          min-width: 38px;
          min-height: 38px;
        }
        .tx {
          flex-wrap: wrap;
          gap: 0.35rem 0.6rem;
          padding: 0.65rem 0;
        }
        .tx .badge {
          font-size: 0.62rem;
        }
        .tx strong {
          font-size: 0.9rem;
        }
        .tx .muted {
          flex-basis: 100%;
          order: 4;
          font-size: 0.74rem;
        }
        .tx .value {
          order: 3;
          flex-basis: auto;
          font-size: 0.95rem;
          margin-left: auto;
        }
      }
    `,
  ],
})
export class Investments implements OnDestroy {
  private readonly investmentsApi = inject(InvestmentsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  readonly onboarding = inject(Onboarding);

  readonly portfolio = signal<Portfolio | null>(null);
  readonly transactions = signal<InvestmentTransaction[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly assetFormOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly portfolioLoading = signal(true);
  // A failed request must not read as "you own nothing": keep the failure as
  // state and let the cards show an error with a retry, like every other page.
  readonly portfolioError = signal(false);
  readonly txError = signal(false);

  readonly txTypes: InvestmentTxType[] = ['buy', 'sell', 'dividend', 'fee'];

  assetForm = { name: '', tickerOrCode: '', type: 'stock' as AssetType };
  txForm = {
    assetId: '',
    type: 'buy' as InvestmentTxType,
    units: null as number | null,
    pricePerUnit: null as number | null,
    fee: 0,
    occurredOn: new Date().toISOString().slice(0, 10),
    fundingAccountId: '',
  };
  prices: Record<string, number | null> = {};

  constructor() {
    this.accountsApi.list().subscribe((accounts) => this.accounts.set(accounts));
    this.load();
    this.actions.set({
      label: 'Add an asset',
      icon: 'add',
      run: () => this.assetFormOpen.set(true),
    });
  }

  ngOnDestroy(): void {
    this.actions.clear();
  }

  gain(value: string | number | null | undefined): number {
    return Number(value ?? 0);
  }

  load(): void {
    this.portfolioLoading.set(this.portfolio() === null);
    this.portfolioError.set(false);
    this.txError.set(false);
    this.investmentsApi.portfolio().subscribe({
      next: (p) => {
        this.portfolioLoading.set(false);
        this.portfolio.set(p);
        if (!this.txForm.assetId && p.holdings.length) {
          this.txForm.assetId = p.holdings[0].id;
        }
      },
      error: () => {
        this.portfolioLoading.set(false);
        this.portfolioError.set(true);
      },
    });
    this.investmentsApi.transactions().subscribe({
      next: (t) => this.transactions.set(t),
      error: () => this.txError.set(true),
    });
  }

  private handle(stream: Observable<unknown>): void {
    this.busy.set(true);
    this.error.set(null);
    stream.subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const message = (err as { error?: { message?: string } })?.error?.message;
        this.error.set(message ?? 'Request failed.');
      },
    });
  }

  createAsset(): void {
    const name = this.assetForm.name.trim();
    if (!name) {
      return;
    }
    this.handle(
      this.investmentsApi.createAsset({
        type: this.assetForm.type,
        name,
        tickerOrCode: this.assetForm.tickerOrCode.trim() || undefined,
      }),
    );
    this.assetForm = { name: '', tickerOrCode: '', type: this.assetForm.type };
    this.assetFormOpen.set(false);
  }

  removeAsset(holding: Holding): void {
    // This one takes its investment transactions with it, and the server
    // cascades. Undo only holds the request back inside the six-second offer,
    // so the copy has to say plainly what a timeout means.
    const index = this.portfolio()?.holdings.indexOf(holding) ?? -1;
    const current = this.portfolio();
    if (current) {
      this.portfolio.set(
        this.withHoldings(
          current,
          current.holdings.filter((row) => row.id !== holding.id),
        ),
      );
    }
    this.feedback.offer(
      `Deleted ${holding.name}. Its investment transactions go with it`,
      () => this.investmentsApi.removeAsset(holding.id),
      () => {
        const snapshot = this.portfolio();
        if (!snapshot) {
          return;
        }
        const rows = [...snapshot.holdings];
        rows.splice(Math.max(0, index), 0, holding);
        this.portfolio.set(this.withHoldings(snapshot, rows));
      },
      () => this.load(),
    );
  }

  // The server returns the totals alongside the holdings; after a local remove
  // or restore they have to be rebuilt the same way so the cards never show a
  // summary that disagrees with the list under them.
  private withHoldings(portfolio: Portfolio, holdings: Holding[]): Portfolio {
    let totalCost = 0;
    let totalValue = 0;
    const byType = new Map<string, number>();
    for (const h of holdings) {
      const cost = Number(h.costBasisMinor) || 0;
      const value = Number(h.marketValueMinor) || 0;
      totalCost += cost;
      totalValue += value;
      byType.set(h.type, (byType.get(h.type) ?? 0) + value);
    }
    const totalGain = totalValue - totalCost;
    return {
      ...portfolio,
      holdings,
      totalCostMinor: totalCost,
      totalValueMinor: totalValue,
      totalGainMinor: totalGain,
      totalGainPct: totalCost > 0 ? Math.round((totalGain / totalCost) * 1000) / 10 : null,
      allocation: [...byType].map(([type, valueMinor]) => ({
        type: type as AssetType,
        valueMinor,
      })),
    };
  }

  addPrice(holding: Holding): void {
    const price = Math.round(Number(this.prices[holding.id]) || 0);
    if (price <= 0) {
      return;
    }
    this.handle(
      this.investmentsApi.addPrice(holding.id, price, new Date().toISOString().slice(0, 10)),
    );
    this.prices[holding.id] = null;
  }

  createTransaction(): void {
    const units = Number(this.txForm.units) || 0;
    const price = Number(this.txForm.pricePerUnit) || 0;
    if (!this.txForm.assetId || units <= 0 || price < 0) {
      return;
    }
    this.handle(
      this.investmentsApi.createTransaction({
        assetId: this.txForm.assetId,
        type: this.txForm.type,
        units,
        pricePerUnit: price,
        feeMinor: Math.round(Number(this.txForm.fee) || 0),
        occurredOn: this.txForm.occurredOn,
        fundingAccountId: this.txForm.fundingAccountId || undefined,
      }),
    );
    this.txForm.units = null;
    this.txForm.pricePerUnit = null;
    this.txForm.fee = 0;
  }
}
