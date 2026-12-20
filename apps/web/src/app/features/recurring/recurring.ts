import { DatePipe } from '@angular/common';
import { Component, HostListener, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { AccountsApi } from '../../core/api/accounts.api';
import {
  Account,
  Category,
  Frequency,
  RecurringRule,
  TransactionType,
} from '../../core/api/api.models';
import { CategoriesApi } from '../../core/api/categories.api';
import { RecurringApi } from '../../core/api/recurring.api';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { TypeToggle } from '../../shared/type-toggle';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';

@Component({
  selector: 'app-recurring',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    CurrencyMinorPipe,
    MoneyInput,
    PageState,
    TypeToggle,
    FirstHint,
  ],
  template: `
    <div class="page">
      @if (!onboarding.hasHint('recurring')) {
        <fd-first-hint (ack)="onboarding.markHint('recurring')">
          Recurring is for bills that come back every month or week. Mark them once.
        </fd-first-hint>
      }
      @if (formOpen()) {
      <!-- The builder is a sheet, not a card in the flow: writing a rule is a
           different job from reading the list, and the list should not jump
           down while you decide. -->
      <div class="sheet-scrim" (click)="closeForm()"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rule-sheet-title">
        <header class="sheet-head">
          <div>
            <h2 id="rule-sheet-title">New recurring rule</h2>
            <p class="sheet-sub">Rent, salary, subscriptions: create them once and they repeat.</p>
          </div>
          <button mat-icon-button type="button" aria-label="Close the rule builder" (click)="closeForm()">
            <mat-icon>close</mat-icon>
          </button>
        </header>
        <mat-card class="sheet-card" appearance="outlined">
        <mat-card-header>
          <mat-card-title>Details</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <fd-type-toggle
            class="toggles"
            [value]="form.type"
            (valueChange)="setType($event)"
          />

          <form class="row" (ngSubmit)="create()">
            <mat-form-field appearance="outline">
              <mat-label>Amount (IDR)</mat-label>
              <input matInput name="amount" fdMoney inputmode="numeric" min="1" [(ngModel)]="form.amount" required />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>{{ form.type === 'transfer' ? 'From' : 'Account' }}</mat-label>
              <mat-select name="account" [(ngModel)]="form.accountId" required>
                @for (account of accounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            @if (form.type === 'transfer') {
              <mat-form-field appearance="outline">
                <mat-label>To</mat-label>
                <mat-select name="toAccount" [(ngModel)]="form.toAccountId" required>
                  @for (account of accounts(); track account.id) {
                    <mat-option [value]="account.id">{{ account.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            } @else {
              <mat-form-field appearance="outline">
                <mat-label>Category</mat-label>
                <mat-select name="category" [(ngModel)]="form.categoryId" required>
                  @for (category of selectableCategories(); track category.id) {
                    <mat-option [value]="category.id">{{ category.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline">
              <mat-label>Frequency</mat-label>
              <mat-select name="frequency" [(ngModel)]="form.frequency">
                @for (f of frequencies; track f) {
                  <mat-option [value]="f">{{ f }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline" class="small">
              <mat-label>Every</mat-label>
              <input matInput name="interval" type="number" min="1" max="12" [(ngModel)]="form.interval" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Starts</mat-label>
              <input matInput name="start" type="date" [(ngModel)]="form.startDate" required />
            </mat-form-field>
            <mat-form-field appearance="outline" class="note-field">
              <mat-label>Note</mat-label>
              <input matInput name="note" [(ngModel)]="form.note" maxlength="280" />
            </mat-form-field>
            <div class="form-actions">
              <button mat-stroked-button type="button" class="cancel" [disabled]="busy()" (click)="closeForm()">
                Cancel
              </button>
              <button mat-flat-button type="submit" class="save" [disabled]="busy()">
                <mat-icon>add</mat-icon>
                Add rule
              </button>
            </div>
          </form>
          @if (error()) {
            <p class="error">{{ error() }}</p>
          }
        </mat-card-content>
        </mat-card>
      </div>
      }

      <mat-card>
        <mat-card-header>
          <mat-card-title>Your rules</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <div class="toolbar">
            <button mat-stroked-button type="button" (click)="runNow()" [disabled]="busy()">
              <mat-icon>play_arrow</mat-icon>
              Run due now
            </button>
            @if (runResult() !== null) {
              <span class="muted">Created {{ runResult() }} transaction(s).</span>
            }
          </div>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }

          <ul class="list">
            @if (viewState(); as state) {
              <fd-page-state
                [kind]="state"
                [title]="state === 'error' ? 'Could not load your rules' : 'Loading your rules'"
                [message]="state === 'error'
                  ? 'The server did not answer. Nothing has run in the meantime.'
                  : 'Checking which bills repeat and when they are next due.'"
                [rows]="'84,74,88'"
                (retry)="load()"
              />
            } @else {
            @for (rule of rules(); track rule.id) {
              <li [class.inactive]="!rule.isActive">
                <div class="left">
                  <span class="dot" [style.background]="rule.category?.color || '#90a4ae'"></span>
                  <div>
                    <strong>
                      {{ rule.category?.name || (rule.templateType === 'transfer' ? 'Transfer' : 'Uncategorized') }}
                      · {{ rule.templateAmountMinor | currencyMinor }}
                    </strong>
                    <span class="meta">
                      {{ rule.frequency }} every {{ rule.interval }} ·
                      {{ rule.account.name }}
                      @if (rule.toAccount) {
                        → {{ rule.toAccount.name }}
                      }
                      · next {{ rule.nextRunOn | date: 'mediumDate' }}
                      @if (rule.templateNote) {
                        · {{ rule.templateNote }}
                      }
                    </span>
                  </div>
                </div>
                <div class="right">
                  <mat-slide-toggle
                    [checked]="rule.isActive"
                    (change)="toggle(rule, $event.checked)"
                    aria-label="Active"
                  />
                  <button mat-icon-button aria-label="Delete rule" (click)="remove(rule)">
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
              </li>
            } @empty {
              <li class="muted">No rules yet. Add one above.</li>
            }
            }
          </ul>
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
      // ---------------------------------------------------------------------
      // Rule builder sheet
      // ---------------------------------------------------------------------
      .sheet-scrim {
        position: fixed;
        inset: 0;
        z-index: 40;
        background: rgb(8 12 8 / 0.45);
      }
      .sheet {
        position: fixed;
        z-index: 41;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        width: min(720px, calc(100vw - 32px));
        max-height: min(86dvh, 780px);
        overflow: auto;
        border: 1px solid var(--fd-line);
        border-radius: 16px;
        background: var(--fd-surface);
        box-shadow: 0 24px 60px rgb(0 0 0 / 0.32);
      }
      .sheet-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 1rem;
        padding: 20px 20px 0;
      }
      .sheet-head h2 {
        margin: 0;
        font-family: var(--fd-font-display);
        font-size: 1.25rem;
        font-weight: 600;
      }
      .sheet-sub {
        margin: 4px 0 0;
        font-size: 0.84rem;
        color: var(--fd-ink-soft);
      }
      .sheet-card {
        margin: 12px;
        box-shadow: none;
      }
      .toggles {
        margin-bottom: 0.75rem;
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
        flex: 0 1 90px;
      }
      .row mat-form-field.note-field {
        flex: 1 1 300px;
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
      .toolbar {
        display: flex;
        align-items: center;
        gap: 1rem;
        margin-bottom: 0.75rem;
      }
      .list {
        list-style: none;
        padding: 0;
        margin: 0;
      }
      .list li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        padding: 0.6rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .list li:last-child {
        border-bottom: 0;
      }
      .list li.inactive {
        opacity: 0.55;
      }
      .left {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: 0;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
      }
      .meta {
        display: block;
        font-size: 0.78rem;
        color: var(--mat-sys-on-surface-variant);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .right {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex: none;
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
      }
      .error {
        color: var(--mat-sys-error);
        margin: 0.5rem 0 0;
      }
      @media (max-width: 640px) {
        /* On a phone the sheet comes up from the bottom edge, where the thumb
           already is, and the form scrolls inside it. */
        .sheet {
          top: auto;
          left: 0;
          right: 0;
          bottom: 0;
          transform: none;
          width: 100%;
          max-height: 92dvh;
          border-radius: 18px 18px 0 0;
        }
        .sheet-head {
          padding: 16px 16px 0;
        }
        .sheet-card {
          margin: 10px;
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
        .row mat-form-field.note-field {
          grid-column: 1 / -1;
        }
        .row .form-actions {
          grid-column: 1 / -1;
          margin-left: 0;
          width: 100%;
        }
        .row .form-actions .mat-mdc-button-base {
          flex: 1 1 0;
          width: 100%;
          height: 48px;
        }
        .toggles {
          margin-bottom: 0.85rem;
        }
        .toolbar {
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .list li {
          align-items: flex-start;
          gap: 0.6rem;
          padding: 0.75rem 0;
        }
        .left {
          gap: 0.55rem;
        }
        .left strong {
          font-size: 0.9rem;
          line-height: 1.35;
          overflow-wrap: anywhere;
        }
        .meta {
          white-space: normal;
          overflow-wrap: anywhere;
          line-height: 1.45;
        }
        .right {
          flex-direction: column;
          align-items: flex-end;
          gap: 0.25rem;
        }
        .right .mat-mdc-icon-button {
          width: 36px;
          height: 36px;
          min-width: 36px;
          min-height: 36px;
        }
      }
    `,
  ],
})
export class Recurring implements OnDestroy {
  private readonly recurringApi = inject(RecurringApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  readonly onboarding = inject(Onboarding);

  readonly rules = signal<RecurringRule[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly formOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly runResult = signal<number | null>(null);

  readonly frequencies: Frequency[] = ['daily', 'weekly', 'monthly', 'yearly'];

  form = {
    type: 'expense' as TransactionType,
    amount: null as number | null,
    accountId: '',
    toAccountId: '',
    categoryId: '',
    frequency: 'monthly' as Frequency,
    interval: 1,
    startDate: new Date().toISOString().slice(0, 10),
    note: '',
  };

  selectableCategories(): Category[] {
    return this.categories().filter((c) => c.type === this.form.type);
  }

  constructor() {
    this.accountsApi.list().subscribe((accounts) => {
      this.accounts.set(accounts);
      this.form.accountId = accounts[0]?.id ?? '';
    });
    this.categoriesApi.list().subscribe((categories) => {
      this.categories.set(categories);
      this.syncCategory();
    });
    this.load();
    this.actions.set({
      label: 'Add a rule',
      icon: 'add',
      run: () => this.openForm(),
    });
  }

  ngOnDestroy(): void {
    this.actions.clear();
  }

  /** Opens the builder sheet and puts the cursor in the amount field. */
  openForm(): void {
    this.formOpen.set(true);
    setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>('input[name=amount]');
      el?.focus({ preventScroll: true });
    }, 60);
  }

  /**
   * A modal sheet has to close on Escape as well as on the button: the scrim
   * is mouse-only, and a keyboard user has no way out otherwise.
   */
  closeForm(): void {
    this.formOpen.set(false);
    this.error.set(null);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.formOpen()) {
      this.closeForm();
    }
  }

  load(): void {
    this.loading.set(this.rules().length === 0);
    this.loadError.set(false);
    this.recurringApi.list().subscribe({
      next: (rules) => {
        this.loading.set(false);
        this.rules.set(rules);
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

  setType(type: TransactionType): void {
    this.form.type = type;
    this.syncCategory();
  }

  private syncCategory(): void {
    const options = this.selectableCategories();
    if (!options.some((c) => c.id === this.form.categoryId)) {
      this.form.categoryId = options[0]?.id ?? '';
    }
  }

  create(): void {
    const amount = Math.round(Number(this.form.amount) || 0);
    if (amount <= 0 || !this.form.accountId || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const isTransfer = this.form.type === 'transfer';
    this.recurringApi
      .create({
        templateType: this.form.type,
        templateAccountId: this.form.accountId,
        templateAmountMinor: amount,
        templateNote: this.form.note || undefined,
        frequency: this.form.frequency,
        interval: Number(this.form.interval) || 1,
        startDate: this.form.startDate,
        ...(isTransfer
          ? { templateToAccountId: this.form.toAccountId }
          : { templateCategoryId: this.form.categoryId }),
      })
      .subscribe({
      next: () => {
        this.busy.set(false);
        this.form.amount = null;
        this.form.note = '';
        this.formOpen.set(false);
        this.load();
      },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not save the rule.');
        },
      });
  }

  toggle(rule: RecurringRule, active: boolean): void {
    this.error.set(null);
    this.recurringApi.setActive(rule.id, active).subscribe({
      next: () => this.load(),
      error: (err) => {
        // The switch has already flipped on screen. Reloading puts it back to
        // what the server believes, and the message says why.
        this.error.set(err?.error?.message ?? 'Could not update the rule. Nothing changed.');
        this.load();
      },
    });
  }

  remove(rule: RecurringRule): void {
    const index = this.rules().indexOf(rule);
    this.rules.set(this.rules().filter((row) => row.id !== rule.id));
    this.feedback.offer(
      'Rule deleted. Past transactions stay',
      () => this.recurringApi.remove(rule.id),
      () => {
        const rows = [...this.rules()];
        rows.splice(Math.max(0, index), 0, rule);
        this.rules.set(rows);
      },
      () => this.load(),
    );
  }

  runNow(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.recurringApi.runNow().subscribe({
      next: (res) => {
        this.busy.set(false);
        this.runResult.set(res.created);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.runResult.set(null);
        this.error.set(err?.error?.message ?? 'Could not run the due rules. Nothing was created.');
      },
    });
  }
}
