import {DatePipe} from '@angular/common';
import {TransactionsApi} from '../../core/api/transactions.api';
import { Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { AccountsApi } from '../../core/api/accounts.api';
import { Account, AccountType, Transaction } from '../../core/api/api.models';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { Analytics } from '../../core/analytics';
import { FirstHint } from '../../shared/first-hint';
import {
  ACCOUNT_BRANDS,
  AccountBrand,
  accountBrand,
  accountInitials,
} from '../../shared/account-brand';

@Component({
  selector: 'app-accounts',
  imports: [
    DatePipe, RouterLink,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    CurrencyMinorPipe,
    MoneyInput,
    PageState,
    FirstHint,
  ],
  template: `
    <div class="page">
      @if (!onboarding.hasHint('accounts')) {
        <fd-first-hint (ack)="onboarding.markHint('accounts')">
          An account is a wallet, bank, or card. Add the ones you actually use.
        </fd-first-hint>
      }
      @if (formOpen()) {
      <section class="form-card" aria-labelledby="add-account-title">
        <h2 id="add-account-title">Add account</h2>
        <p class="form-lead">Start with a logo. The name and type fill in; change anything after.</p>

        <div class="search">
          <mat-icon aria-hidden="true">search</mat-icon>
          <input
            type="search"
            placeholder="Search bank or wallet"
            aria-label="Search bank or wallet"
            [ngModel]="brandQuery()"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="searchBrands($event)"
          />
        </div>

        @for (group of brandGroups(); track group.type) {
          @if (group.brands.length) {
            <h3 class="group-label">{{ group.label }}</h3>
            <div class="brand-grid">
              @for (brand of group.brands; track brand.key) {
                <button
                  type="button"
                  class="brand"
                  [attr.aria-pressed]="form.logoKey === brand.key"
                  (click)="pick(brand)"
                >
                  <span class="brand-logo"><img [src]="brand.logo" [alt]="brand.name + ' logo'" loading="lazy" /></span>
                  <span class="brand-name">{{ brand.short }}</span>
                </button>
              }
              @if (group.type === 'other') {
                <button
                  type="button"
                  class="brand other"
                  [attr.aria-pressed]="!form.logoKey"
                  (click)="pickOther()"
                >
                  <span class="brand-logo other-logo" aria-hidden="true">
                    <mat-icon>add</mat-icon>
                  </span>
                  <span class="brand-name">Other</span>
                </button>
              }
            </div>
          }
        }

        @if (pickedBrand(); as brand) {
          <p class="recog" role="status">
            <span class="dot" aria-hidden="true"></span>
            {{ brand.name }} recognised: name and type filled in.
          </p>
        }

        <form class="fields" (ngSubmit)="create()">
          <div class="field">
            <label for="acc-name">Name</label>
            <input
              id="acc-name"
              name="name"
              [(ngModel)]="form.name"
              (ngModelChange)="onNameChange($event)"
              [readonly]="isPreset()"
              required
            />
          </div>

          <div class="field">
            <label>Type</label>
            <div class="seg" role="group" aria-label="Account type">
              @for (type of types; track type) {
                <button
                  type="button"
                  [attr.aria-pressed]="form.type === type"
                  [disabled]="isPreset()"
                  (click)="form.type = type"
                >
                  {{ label(type) }}
                </button>
              }
            </div>
          </div>
          <div class="field">
            <label for="acc-opening">Opening balance (IDR)</label>
            <input
              id="acc-opening"
              name="opening"
              fdMoney
              inputmode="numeric"
              [(ngModel)]="form.opening"
            />
          </div>

          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }

          <div class="save-row">
            <button mat-flat-button type="submit" [disabled]="!form.name.trim() || busy()">
              Save account
            </button>
            <button mat-stroked-button type="button" [disabled]="busy()" (click)="closeForm()">
              Cancel
            </button>
            <span class="hint">Cash and investment live under "Other": pick Other to type the name and type.</span>
          </div>
        </form>
      </section>
      }

      <div class="account-grid" [class.with-activity]="accounts().length && !viewState() && !formOpen()">
      <div class="page">
      @if (!viewState() && accounts().length) {
      <div class="total-band">
        <div>
          <span class="t-label">Total balance</span>
          <strong class="t-value" [class.neg]="total() < 0">{{ total() | currencyMinor: currency() }}</strong>
        </div>
        <span class="t-count">{{ accounts().length }} {{ accounts().length === 1 ? 'account' : 'accounts' }}</span>
      </div>

      }
      <div class="cards">
        @if (viewState(); as state) {
          <mat-card>
            <mat-card-content>
              <fd-page-state
                [kind]="state"
                [title]="state === 'error' ? 'Could not load your accounts' : 'Loading your accounts'"
                [message]="state === 'error'
                  ? 'The server did not answer. No balances have changed.'
                  : 'Fetching balances for every account.'"
                [rows]="'70,88,60'"
                (retry)="load()"
              />
            </mat-card-content>
          </mat-card>
        } @else {
        @for (account of accounts(); track account.id) {
          <article class="acc">
            <span
              class="acc-logo"
              [style.--brand]="brandOf(account)?.color || 'var(--fd-line-strong)'"
            >
              @if (brandOf(account); as brand) {
                <img [src]="brand.logo" [alt]="brand.name + ' logo'" loading="lazy" />
              } @else {
                {{ initials(account.name) }}
              }
            </span>
            <div class="acc-name">
              <button class="acc-name-text" type="button" [attr.aria-pressed]="chosen()?.id === account.id"
                (click)="selectActivity(account.id)">{{ account.name }}</button>
              <span class="pill" [class.credit]="account.type === 'credit_card'">{{ label(account.type) }}</span>
            </div>
            <strong
              class="bal"
              [class.neg]="balance(account) < 0"
              >{{ balance(account) > 0 ? '+' : '' }}{{ account.balanceMinor | currencyMinor: account.currency }}</strong
            >
            <div class="meta">
              <span>Opening {{ account.openingBalanceMinor | currencyMinor: account.currency }}</span>
              <span>{{ account.currency }}</span>
            </div>
            <button
              mat-icon-button
              class="kebab"
              aria-label="Account actions"
              [matMenuTriggerFor]="accMenu"
            >
              <mat-icon>more_vert</mat-icon>
            </button>
            <mat-menu #accMenu="matMenu">
              <button mat-menu-item (click)="remove(account)">
                <mat-icon>delete_outline</mat-icon>
                <span>Delete account</span>
              </button>
            </mat-menu>
          </article>
        } @empty {
          <p class="empty">No accounts yet. Add your first one below.</p>
        }
        }
        <button class="acc add-dashed" type="button" (click)="openForm()">
          <span class="plus" aria-hidden="true">+</span>
          <span class="add-copy"><b>Add an account</b><small>Bank, wallet, card or cash</small></span>
        </button>
      </div>
      </div>
      @if (accounts().length && !viewState() && !formOpen()) {
        <section class="activity" aria-label="Account activity">
          <header>
            <h2>{{ chosen() ? chosen()?.name + ' activity' : 'Recent transactions' }}</h2>
            <a routerLink="/transactions" [queryParams]="{accountId:chosen()?.id}">Ledger ›</a>
          </header>
          @if (chosen()) {
            <button mat-button type="button" (click)="selectActivity('')">All accounts</button>
          }
          @if (activityError()) {
            <button mat-button type="button" (click)="refresh.update(increment)">Activity unavailable. Try again</button>
          } @else if (activity(); as rows) {
            @for (tx of rows; track tx.id) {
              <div class="entry">
                <span>{{ tx.note || tx.category?.name || 'Transfer' }}
                  <small>{{ tx.occurredOn | date:'d MMM' }} · {{ tx.account.name }}{{ tx.toAccount ? ' → ' + tx.toAccount.name : '' }}</small>
                </span>
                <strong [class.neg]="tx.type === 'expense'">{{ tx.type === 'expense' ? '−' : tx.type === 'income' ? '+' : '' }}{{ tx.amountMinor | currencyMinor }}</strong>
              </div>
            } @empty { <p class="muted">No transactions yet.</p> }
          } @else { <p role="status">Loading activity…</p> }
        </section>
      }
      </div>
    </div>
  `,
  styles: [
    `
      .page {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
      .account-grid {display:grid;gap:20px;align-items:start;grid-template-columns:100%}
      @media(min-width:1100px) {
        .with-activity {grid-template-columns:minmax(0,1.28fr) minmax(0,1fr)}
      }
      .activity {padding:20px;border-radius:20px;border:1px solid var(--fd-line);background:var(--fd-surface);overflow-wrap:anywhere;scroll-margin:80px}
      .activity header,.entry {display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}
      .activity h2 {font:650 22px/1.15 var(--fd-font-display);margin:0;letter-spacing:-.035em}
      .activity a {flex:none;font-size:14px;font-weight:600;text-decoration:none}
      .entry {font-size:15px;font-weight:600;border-top:1px solid var(--fd-line);padding:14px 0}
      .entry small {display:block;color:var(--fd-ink-soft);font-weight:400;margin-top:4px}
      .entry strong {text-align:right;max-width:48%}
      .entry .neg {color:var(--fd-brick)}
      button.acc-name-text {background:none;color:inherit;font:inherit;padding:0;cursor:pointer;border:0;text-align:left}
      button.acc-name-text::after {content:'';position:absolute;inset:0;border-radius:16px}
      .acc:has([aria-pressed=true]) {border-color:var(--fd-good);background:var(--fd-surface-2)}
      .acc .kebab {z-index:1}
      /* ---------- List: a ledger, not a wall of cards ---------- */
      .total-band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        padding: 16px 18px;
        border-radius: 16px;
        background: var(--fd-pine, #17382a);
        color: var(--fd-on-pine, #f4f0e3);
      }
      .t-label {
        display: block;
        font-size: 0.8rem;
        color: var(--fd-on-pine-soft, #b9c8b9);
      }
      .t-value {
        font-family: var(--fd-font-display, inherit);
        font-size: 1.5rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .t-value.neg {
        color: #f0b7a8;
      }
      .t-count {
        font-size: 0.78rem;
        color: var(--fd-on-pine-soft, #b9c8b9);
      }
      .cards {
        display: grid;
        gap: 10px;
      }
      .acc {
        position: relative;
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) auto 28px;
        gap: 4px 14px;
        align-items: center;
        padding: 14px 16px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 16px;
        background: var(--mat-sys-surface);
      }
      .acc:hover {
        border-color: var(--mat-sys-outline);
      }
      .acc-logo {
        display: grid;
        grid-row: 1 / span 2;
        place-items: center;
        width: 44px;
        height: 44px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 12px;
        /* A paper tile behind a brand mark. Several provider logos are drawn
           in black, so this stays light in both themes on purpose. */
        background: #f4f1e8;
        color: var(--brand, var(--mat-sys-on-surface-variant));
        font-family: var(--fd-font-display, inherit);
        font-size: 0.8rem;
        font-weight: 700;
      }
      .acc-logo img {
        width: 26px;
        height: 26px;
        object-fit: contain;
      }
      .acc-name {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        font-weight: 600;
        font-size: 0.98rem;
      }
      .acc-name-text {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .pill {
        flex: none;
        padding: 2px 8px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent);
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.62rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .pill.credit {
        background: color-mix(in srgb, var(--fd-brick, #a6432f) 14%, transparent);
        color: var(--fd-brick, #a6432f);
      }
      .bal {
        grid-column: 2;
        font-family: var(--fd-font-display, inherit);
        font-size: 1.15rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
      }
      .bal.neg {
        color: var(--fd-brick, #a6432f);
      }
      .meta {
        display: grid;
        grid-column: 3;
        grid-row: 1 / span 2;
        gap: 2px;
        justify-items: end;
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.75rem;
        text-align: right;
      }
      .meta span:first-child {
        font-variant-numeric: tabular-nums;
      }
      .kebab {
        grid-column: 4;
        grid-row: 1;
        align-self: start;
        width: 28px;
        height: 28px;
        color: var(--mat-sys-on-surface-variant);
      }
      .acc:hover .kebab,
      .acc:focus-within .kebab {
        display: inline-flex;
      }
      /* Hidden but not removed: a display:none kebab would collapse the grid
         track and let the meta text run under where the button appears. */
      .acc:not(:hover):not(:focus-within) .kebab {
        visibility: hidden;
      }
      .empty {
        margin: 0;
        padding: 18px 16px;
        color: var(--mat-sys-on-surface-variant);
      }
      .add-dashed {
        grid-template-columns: 44px 1fr;
        justify-items: start;
        padding: 14px 16px;
        border: 1.5px dashed var(--mat-sys-outline);
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
        width: 100%;
      }
      .add-dashed:hover {
        border-color: var(--mat-sys-outline);
      }
      .add-dashed .plus {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent);
        color: var(--fd-pine, #17382a);
        font-size: 1.3rem;
      }
      .add-copy b {
        display: block;
        font-weight: 600;
      }
      .add-copy small {
        color: var(--mat-sys-on-surface-variant);
      }
      .error {
        color: var(--mat-sys-error);
        margin: 0.5rem 0 0;
      }

      /* ---------- Form: logo first ---------- */
      .form-card {
        padding: 18px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 16px;
        background: var(--mat-sys-surface);
      }
      .form-card h2 {
        margin: 0;
        font-family: var(--fd-font-display, inherit);
        font-size: 1.02rem;
      }
      .form-lead {
        margin: 4px 0 14px;
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.84rem;
      }
      .search {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 44px;
        padding: 0 12px;
        margin-bottom: 12px;
        border: 1px solid var(--mat-sys-outline);
        border-radius: 10px;
        background: var(--mat-sys-surface);
        color: var(--mat-sys-on-surface-variant);
      }
      .search input {
        flex: 1;
        border: 0;
        outline: 0;
        background: transparent;
        color: inherit;
        font: 400 0.95rem inherit;
      }
      .group-label {
        margin: 12px 0 6px;
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.72rem;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .brand-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
        gap: 8px;
      }
      .brand {
        position: relative;
        display: grid;
        justify-items: center;
        gap: 6px;
        padding: 10px 4px 8px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 12px;
        background: var(--mat-sys-surface);
        color: var(--mat-sys-on-surface-variant);
        font: 500 0.66rem inherit;
        cursor: pointer;
      }
      .brand:hover {
        border-color: var(--mat-sys-outline);
      }
      .brand[aria-pressed='true'] {
        border-color: var(--fd-marigold, #d9a441);
        box-shadow: inset 0 0 0 1px var(--fd-marigold, #d9a441);
        color: var(--mat-sys-on-surface);
      }
      .brand-logo {
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: 10px;
        background: #f4f1e8;
      }
      .brand[aria-pressed='true'] .brand-logo {
        outline: 2px solid var(--fd-marigold, #d9a441);
        outline-offset: 1px;
      }
      .brand-logo img {
        width: 24px;
        height: 24px;
        object-fit: contain;
      }
      .brand-name {
        max-width: 100%;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .tick {
        display: none;
      }
      /* Selection is carried by the marigold ring alone; the old check added
         height, a second signal, and a colour nobody could read. */
      /* Other lives in the grid beside Cash, same tile shape: one list of
         options, one size, no dashed sidebar row. */
      .brand.other {
        border: 1px solid var(--mat-sys-outline-variant);
      }
      .other-logo {
        background: color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent);
        color: var(--fd-ink-soft, var(--mat-sys-on-surface-variant));
      }
      .recog {
        display: flex;
        align-items: center;
        gap: 10px;
        margin: 14px 0 0;
        padding: 10px 12px;
        border-radius: 10px;
        background: color-mix(in srgb, var(--fd-good, #2f6b46) 10%, transparent);
        color: var(--fd-good, #2f6b46);
        font-size: 0.84rem;
        font-weight: 500;
      }
      .recog .dot {
        flex: none;
        width: 8px;
        height: 8px;
        border-radius: 99px;
        background: var(--fd-good, #2f6b46);
      }
      .fields {
        display: grid;
        gap: 12px;
        margin-top: 14px;
      }
      .field {
        display: grid;
        gap: 6px;
      }
      .field label {
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.8rem;
        font-weight: 600;
      }
      .field input {
        height: 44px;
        padding: 0 12px;
        border: 1px solid var(--mat-sys-outline);
        border-radius: 10px;
        background: var(--mat-sys-surface);
        color: inherit;
        font: 400 0.95rem inherit;
      }
      /* Same segmented control as the transaction type toggle: a pill track
         hugging its chips, not a bar stretched to the card edge. */
      .seg {
        display: inline-flex;
        justify-self: start;
        max-width: 100%;
        gap: 2px;
        padding: 3px;
        border: 1px solid var(--fd-line, var(--mat-sys-outline-variant));
        border-radius: 999px;
        background: var(--fd-surface-2, color-mix(in srgb, var(--mat-sys-on-surface) 8%, transparent));
        overflow-x: auto;
        scrollbar-width: none;
      }
      .seg::-webkit-scrollbar {
        display: none;
      }
      .seg button {
        flex: none;
        padding: 7px 16px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--fd-ink-soft, var(--mat-sys-on-surface-variant));
        font: 600 0.85rem inherit;
        line-height: 1.2;
        white-space: nowrap;
        cursor: pointer;
      }
      .seg button[aria-pressed='true'] {
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
        box-shadow: none;
      }
      .seg button:disabled {
        cursor: default;
        color: var(--mat-sys-on-surface-variant);
        opacity: 0.55;
      }
      .seg button[aria-pressed='true']:disabled {
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
        opacity: 1;
      }
      .field input[readonly] {
        color: var(--mat-sys-on-surface-variant);
        background: color-mix(in srgb, var(--mat-sys-on-surface) 4%, var(--mat-sys-surface));
      }
      .seg button:focus-visible {
        outline: 2px solid var(--fd-marigold, #d9a441);
        outline-offset: 1px;
      }
      @media (max-width: 640px) {
        .seg {
          display: flex;
          width: 100%;
        }
        .seg button {
          flex: 1 1 0;
          padding: 10px 8px;
          font-size: 0.8rem;
        }
      }
      .save-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 16px;
      }
      .save-row .hint {
        color: var(--mat-sys-on-surface-variant);
        font-size: 0.78rem;
      }
      @media (max-width: 640px) {
        .acc {
          grid-template-columns: 40px minmax(0, 1fr) 28px;
          padding: 12px 14px;
        }
        .acc-logo {
          width: 40px;
          height: 40px;
        }
        .meta {
          grid-column: 2;
          grid-row: auto;
          grid-auto-flow: column;
          gap: 10px;
          justify-items: start;
          padding-top: 2px;
          text-align: left;
        }
        .bal {
          grid-column: 2;
        }
        /* No hover on a phone: the menu is the only way in, so it stays. */
        .kebab {
          grid-row: 1;
          grid-column: 3;
        }
        .acc:not(:hover):not(:focus-within) .kebab {
          visibility: visible;
        }
        .brand-grid {
          grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
          gap: 6px;
        }
        .t-value {
          font-size: 1.3rem;
        }
      }
    `,
  ],
})
export class Accounts implements OnDestroy {
  private readonly api = inject(AccountsApi);
  private readonly ledger = inject(TransactionsApi);
  readonly selectedAccount = signal('');
  readonly chosen = computed(() => this.accounts().find(a=>a.id===this.selectedAccount()));
  readonly activity = signal<Transaction[] | null>(null);
  readonly activityError = signal(false);
  readonly refresh = signal(0);
  readonly increment = (n:number) => n+1;

  selectActivity(id:string): void {
    this.selectedAccount.set(id);
    if (id && window.innerWidth < 1100) document.querySelector('.activity')?.scrollIntoView({block:'start'});
  }
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  private readonly analytics = inject(Analytics);
  readonly onboarding = inject(Onboarding);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly accounts = signal<Account[]>([]);
  readonly formOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly brandQuery = signal('');

  readonly types: AccountType[] = [
    'bank',
    'cash',
    'ewallet',
    'credit_card',
    'investment',
  ];

  /** The picker groups by type in the order a person thinks: bank, wallet... */
  readonly brandGroups = computed(() => {
    const query = this.brandQuery().trim().toLowerCase();
    const matches = query
      ? ACCOUNT_BRANDS.filter(
          (brand) =>
            brand.name.toLowerCase().includes(query) ||
            brand.aliases.some((alias) => alias.includes(query)),
        )
      : ACCOUNT_BRANDS;
    const known = matches.filter((b) => b.type !== 'cash');
    return [
      { type: 'bank', label: 'Banks', brands: known.filter((b) => b.type === 'bank') },
      { type: 'ewallet', label: 'E-wallets', brands: known.filter((b) => b.type === 'ewallet') },
      { type: 'credit_card', label: 'Cards', brands: known.filter((b) => b.type === 'credit_card') },
      { type: 'other', label: 'Other', brands: matches.filter((b) => b.type === 'cash') },
    ];
  });

  form = { name: '', type: 'bank' as AccountType, logoKey: '' as string, opening: 0 };

  /** Re-read on every pass: the form object is plain, so a computed would memoize. */
  pickedBrand(): AccountBrand | null {
    return ACCOUNT_BRANDS.find((b) => b.key === this.form.logoKey) ?? null;
  }

  /**
   * A known brand owns the name and the type: the fields read back the
   * catalogue and editing them would only desync the logo from the account.
   * Choosing "Other" hands both back to the user, for cash, investment and
   * anything the catalog does not know yet.
   */
  isPreset(): boolean {
    return !!this.pickedBrand();
  }

  /** The "Other" tile: a plain account with a name and type the user owns. */
  pickOther(): void {
    this.form.logoKey = '';
  }

  constructor() {
    effect(cleanup => {
      if (!this.accounts().length || this.formOpen() || this.viewState()) return;
      this.refresh();
      this.activity.set(null);
      this.activityError.set(false);
      const request = this.ledger.list({accountId:this.chosen()?.id,limit:5}).subscribe({
        next: page => this.activity.set(page.items),
        error: () => this.activityError.set(true),
      });
      cleanup(() => request.unsubscribe());
    });
    this.load();
    if (this.route.snapshot.queryParamMap.get('add')) {
      // Sent here from a screen that needs an account first (transactions):
      // open the form so the next step is right there.
      this.formOpen.set(true);
    }
    // `?add=1` opened this form; closing it must drop the flag, or a reload
    // pops the form back open after the user said no.
    effect(() => this.syncAddFlag(this.formOpen()));
    this.actions.set({
      label: 'Add an account',
      icon: 'add',
      run: () => this.formOpen.set(true),
    });
  }

  private syncAddFlag(open: boolean): void {
    if (!open && this.route.snapshot.queryParamMap.get('add')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { add: null },
        queryParamsHandling: 'merge',
      });
    }
  }

  ngOnDestroy(): void {
    this.actions.clear();
  }

  label(type: AccountType): string {
    return type.replace('_', ' ');
  }

  currency(): string {
    return this.accounts()[0]?.currency ?? 'IDR';
  }

  total(): number {
    return this.accounts().reduce((sum, account) => sum + this.balance(account), 0);
  }

  balance(account: Account): number {
    return Number(account.balanceMinor);
  }

  brandOf(account: Account): AccountBrand | null {
    return account.logoKey
      ? ACCOUNT_BRANDS.find((b) => b.key === account.logoKey) ?? accountBrand(account.name)
      : accountBrand(account.name);
  }

  initials(name: string): string {
    return accountInitials(name);
  }

  searchBrands(query: string): void {
    this.brandQuery.set(query);
  }

  openForm(): void {
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  pick(brand: AccountBrand): void {
    if (this.form.logoKey === brand.key) {
      // Picking the selected brand again hands the fields back: the same
      // gesture as choosing Other, so there is always one obvious way out.
      this.pickOther();
      return;
    }
    this.form.logoKey = brand.key;
    this.form.type = brand.type;
    this.form.name = brand.name;
  }

  onNameChange(name: string): void {
    if (this.isPreset()) {
      return;
    }
    const brand = accountBrand(name);
    if (brand && !this.form.logoKey) {
      this.form.logoKey = brand.key;
      this.form.type = brand.type;
    }
  }

  load(): void {
    this.loading.set(this.accounts().length === 0);
    this.loadError.set(false);
    this.api.list().subscribe({
      next: (accounts) => {
        this.loading.set(false);
        this.accounts.set(accounts);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  viewState(): 'loading' | 'error' | null {
    if (this.loadError()) {
      return 'error';
    }
    return this.loading() ? 'loading' : null;
  }

  create(): void {
    if (!this.form.name || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api
      .create({
        name: this.form.name,
        type: this.form.type,
        logoKey: this.form.logoKey || undefined,
        // IDR has no minor fraction, so rupiah input equals minor units.
        openingBalanceMinor: Math.round(Number(this.form.opening) || 0),
      })
      .subscribe({
        next: () => {
          this.analytics.event('account_create', { account_type: this.form.type });
          this.form = { name: '', type: 'bank', logoKey: '', opening: 0 };
          this.busy.set(false);
          this.formOpen.set(false);
          this.load();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not create the account.');
        },
      });
  }

  remove(account: Account): void {
    // Deleting an account hides its transactions. That is bigger than a row,
    // so the offer says exactly what goes away, and it stays open long enough
    // to read. Undo is complete: the delete only reaches the server once the
    // offer closes, so the account returns with its transactions attached.
    const index = this.accounts().indexOf(account);
    this.accounts.set(this.accounts().filter((row) => row.id !== account.id));
    this.feedback.offer(
      `Deleted "${account.name}". Its transactions are kept but hidden`,
      () => this.api.remove(account.id),
      () => {
        const rows = [...this.accounts()];
        rows.splice(Math.max(0, index), 0, account);
        this.accounts.set(rows);
      },
      () => this.load(),
    );
  }
}
