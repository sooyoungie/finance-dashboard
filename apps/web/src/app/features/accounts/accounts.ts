import { Component, effect, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountsApi } from '../../core/api/accounts.api';
import { Account, AccountType } from '../../core/api/api.models';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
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
      @if (!onboarding.hasHint('accounts')) {
        <fd-first-hint (ack)="onboarding.markHint('accounts')">
          An account is a wallet, bank, or card. Add the ones you actually use.
        </fd-first-hint>
      }
      @if (formOpen()) {
      <mat-card>
        <mat-card-header>
          <mat-card-title>Add account</mat-card-title>
          <mat-card-subtitle>Name it first, then pick a logo if you want one</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <form class="row" (ngSubmit)="create()">
            <mat-form-field appearance="outline">
              <mat-label>Name</mat-label>
              <input matInput name="name" [(ngModel)]="form.name" (ngModelChange)="onNameChange($event)" required />
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Type</mat-label>
              <mat-select name="type" [(ngModel)]="form.type">
                @for (type of types; track type) {
                  <mat-option [value]="type">{{ label(type) }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Opening balance (IDR)</mat-label>
              <input
                matInput
                name="opening"
                fdMoney
                inputmode="numeric"
                [(ngModel)]="form.opening"
              />
            </mat-form-field>

            <!-- The logo is optional and comes after the name: sixteen images
                 before a single text field made a one-line task look long. -->
            <div class="logo-picker">
              @for (brand of brands; track brand.key) {
                <button
                  type="button"
                  class="pick"
                  [class.selected]="form.logoKey === brand.key"
                  [style.--brand]="brand.color"
                  (click)="pick(brand)"
                  [attr.aria-label]="'Use ' + brand.name + ' logo'"
                >
                  <span class="pick-logo"><img [src]="brand.logo" [alt]="brand.name + ' logo'" loading="lazy" /></span>
                  <span class="pick-name">{{ brand.short }}</span>
                </button>
              }
              <button
                type="button"
                class="pick"
                [class.selected]="form.logoKey === ''"
                (click)="clearPick()"
                aria-label="No logo"
              >
                <span class="pick-logo no-logo"><mat-icon>block</mat-icon></span>
                <span class="pick-name">None</span>
              </button>
            </div>

            <div class="form-actions">
              <button mat-stroked-button type="button" class="cancel" [disabled]="busy()" (click)="formOpen.set(false)">
                Cancel
              </button>
              <button mat-flat-button type="submit" [disabled]="!form.name || busy()">
                <mat-icon>add</mat-icon>
                Add
              </button>
            </div>
          </form>
          @if (error()) {
            <p class="error">{{ error() }}</p>
          }
        </mat-card-content>
      </mat-card>
      }

      <div class="grid">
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
          <mat-card>
            <mat-card-content>
              <div class="head">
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
                <div>
                  <span class="type">{{ label(account.type) }}</span>
                  <h3>{{ account.name }}</h3>
                </div>
                <button
                  mat-icon-button
                  aria-label="Delete account"
                  (click)="remove(account)"
                >
                  <mat-icon>delete_outline</mat-icon>
                </button>
              </div>
              <strong
                class="balance"
                [class.negative]="balance(account) < 0"
                >{{ account.balanceMinor | currencyMinor: account.currency }}</strong
              >
              <span class="opening"
                >Opening
                {{ account.openingBalanceMinor | currencyMinor: account.currency }}</span
              >
            </mat-card-content>
          </mat-card>
        } @empty {
          <mat-card>
            <mat-card-content>
              <p>No accounts yet. Add your first one above.</p>
            </mat-card-content>
          </mat-card>
        }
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
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: flex-start;
      }
      .row mat-form-field {
        flex: 1 1 180px;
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
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 1rem;
      }
      .head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
      }
      .head h3 {
        margin: 0.15rem 0 0.75rem;
      }
      .type {
        font-size: 0.78rem;
        color: var(--mat-sys-on-surface-variant);
      }
      .balance {
        display: block;
        font-size: 1.35rem;
      }
      .balance.negative {
        color: var(--fd-brick);
      }
      .opening {
        font-size: 0.8rem;
        color: var(--mat-sys-on-surface-variant);
      }
      .error {
        color: var(--mat-sys-error);
        margin: 0.5rem 0 0;
      }
      .logo-picker {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(74px, 1fr));
        gap: 0.5rem;
        flex: 1 1 100%;
        margin-bottom: 0.75rem;
      }
      .pick {
        display: grid;
        justify-items: center;
        gap: 4px;
        padding: 8px 4px 6px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 10px;
        background: transparent;
        color: var(--mat-sys-on-surface-variant);
        font: inherit;
        cursor: pointer;
      }
      .pick:hover {
        border-color: var(--mat-sys-outline);
      }
      .pick.selected {
        border-color: var(--brand, var(--mat-sys-primary));
        background: color-mix(in srgb, var(--brand, var(--mat-sys-primary)) 8%, transparent);
      }
      .pick-logo {
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        border-radius: 9px;
        /* A paper tile behind a brand mark. Several provider logos are drawn
           in black, so this stays light in both themes on purpose. */
        background: #f4f1e8;
      }
      .pick-logo img {
        width: 24px;
        height: 24px;
        object-fit: contain;
      }
      .pick-logo.no-logo {
        color: var(--mat-sys-on-surface-variant);
      }
      .pick-name {
        max-width: 100%;
        font-size: 0.62rem;
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .acc-logo {
        display: grid;
        flex: none;
        place-items: center;
        width: 44px;
        height: 44px;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 12px;
        background: #f4f1e8;
        color: var(--brand, var(--mat-sys-on-surface-variant));
        font-family: var(--fd-font-display, inherit);
        font-size: 0.82rem;
        font-weight: 700;
      }
      .acc-logo img {
        width: 28px;
        height: 28px;
        object-fit: contain;
      }
      .head > div {
        min-width: 0;
      }
      @media (max-width: 640px) {
        .row {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 0.6rem;
        }
        .row mat-form-field {
          flex: initial;
          width: 100%;
        }
        .row .form-actions {
          width: 100%;
        }
        .row .form-actions .mat-mdc-button-base {
          flex: 1 1 0;
          width: 100%;
          height: 48px;
        }
        .grid {
          grid-template-columns: minmax(0, 1fr);
          gap: 0.75rem;
        }
        .head {
          align-items: flex-start;
        }
        .head .mat-mdc-icon-button {
          width: 38px;
          height: 38px;
          min-width: 38px;
          min-height: 38px;
          margin: -4px -6px 0 0;
        }
        .balance {
          font-size: 1.5rem;
          font-family: var(--fd-font-display);
          font-variant-numeric: tabular-nums;
          overflow-wrap: anywhere;
        }
        .logo-picker {
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 6px;
        }
        .pick {
          padding: 7px 2px 5px;
        }
        .pick-logo {
          width: 30px;
          height: 30px;
        }
        .pick-name {
          font-size: 0.56rem;
        }
        .acc-logo {
          width: 40px;
          height: 40px;
        }
      }
    `,
  ],
})
export class Accounts implements OnDestroy {
  private readonly api = inject(AccountsApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  readonly onboarding = inject(Onboarding);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly accounts = signal<Account[]>([]);
  readonly formOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly brands = ACCOUNT_BRANDS;

  readonly types: AccountType[] = [
    'bank',
    'cash',
    'ewallet',
    'credit_card',
    'investment',
  ];

  form = { name: '', type: 'bank' as AccountType, logoKey: '' as string, opening: 0 };

  constructor() {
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

  pick(brand: AccountBrand): void {
    this.form.logoKey = brand.key;
    this.form.type = brand.type;
    if (!this.form.name.trim()) {
      this.form.name = brand.name;
    }
  }

  clearPick(): void {
    this.form.logoKey = '';
  }

  onNameChange(name: string): void {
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
