import { DatePipe, DecimalPipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  ActivatedRoute,
  ParamMap,
  Router,
} from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AccountsApi } from '../../core/api/accounts.api';
import {
  Account,
  Attachment,
  Category,
  ImportResult,
  Transaction,
  TransactionType,
} from '../../core/api/api.models';
import { AttachmentsApi } from '../../core/api/attachments.api';
import { CategoriesApi } from '../../core/api/categories.api';
import {
  TransactionsApi,
} from '../../core/api/transactions.api';
import { skip } from 'rxjs';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input';
import { PageState } from '../../shared/page-state';
import { TypeToggle } from '../../shared/type-toggle';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';

@Component({
  selector: 'app-transactions',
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
    PageState,
    TypeToggle,
    FirstHint,
  ],
  template: `
    <div class="page">
      @if (!onboarding.hasHint('transactions')) {
        <fd-first-hint (ack)="onboarding.markHint('transactions')">
          A transaction is money that already moved. A budget is a plan for money
          before it moves.
        </fd-first-hint>
      }
      @if (noAccounts()) {
      <mat-card class="setup-account">
        <mat-card-content>
          <span class="setup-mark" aria-hidden="true"><mat-icon>account_balance_wallet</mat-icon></span>
          <div class="setup-copy">
            <strong>Add an account to start recording</strong>
            <p>
              An account is a wallet, bank, or card. Every transaction belongs
              to one, so add the account you pay from, or the one your salary
              lands in, and this page opens up for adding transactions.
            </p>
          </div>
          <button mat-flat-button type="button" class="setup-action" (click)="goToAccounts()">
            <mat-icon>add</mat-icon>
            Add an account
          </button>
        </mat-card-content>
      </mat-card>
      }
      @if (formOpen() && !noAccounts()) {
      <mat-card>
        <mat-card-header>
          <mat-card-title>@if (editingId()) {Edit transaction} @else {Quick add}</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <fd-type-toggle
            class="toggles"
            [value]="form.type"
            (valueChange)="setType($event)"
          />
          <p class="toggle-helper">
            Expense = money out. Income = money in. Transfer = moving between
            your own accounts.
          </p>

          <form class="row" (ngSubmit)="create()">
            <mat-form-field appearance="outline" class="amount">
              <mat-label>Amount (IDR)</mat-label>
              <input
                matInput
                name="amount"
                fdMoney
                inputmode="numeric"
                min="1"
                [(ngModel)]="form.amount"
                required
              />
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
              <mat-label>Date</mat-label>
              <input
                matInput
                name="date"
                type="date"
                [(ngModel)]="form.occurredOn"
                required
              />
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>Note</mat-label>
              <input matInput name="note" [(ngModel)]="form.note" maxlength="280" />
            </mat-form-field>

            <div class="form-actions">
              <button mat-stroked-button type="button" class="cancel" [disabled]="busy()" (click)="cancelEdit()">
                Cancel
              </button>
              <button mat-flat-button type="submit" class="save" [disabled]="busy() || !canSave()">
                <mat-icon>save</mat-icon>
                @if (editingId()) {Save changes} @else {Save}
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
          <mat-card-title>History</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <!-- One line, one entry: the everyday case is "coffee, 25k, today".
               The full form (note, date, transfer target) is the page-head
               action, so the ledger is not pushed down by paperwork.
               Hidden while the full form is open: two live submit buttons
               writing the same form state is a way to save the wrong thing. -->
          @if (!formOpen() && !noAccounts()) {
          <form class="cmd" (ngSubmit)="quickAdd()">
            <div class="cmd-seg" role="group" aria-label="Kind of transaction">
              <button
                type="button"
                [class.on]="form.type === 'expense'"
                (click)="setType('expense')"
              >Expense</button>
              <button
                type="button"
                [class.on]="form.type === 'income'"
                (click)="setType('income')"
              >Income</button>
              <button
                type="button"
                [class.on]="form.type === 'transfer'"
                (click)="setType('transfer')"
              >Transfer</button>
            </div>

            <p class="toggle-helper cmd-helper">
              Expense = money out. Income = money in. Transfer = moving between
              your own accounts.
            </p>

            <label class="sr-only" for="cmd-amount">Amount in rupiah</label>
            <input
              id="cmd-amount"
              class="cmd-amount"
              name="cmdAmount"
              fdMoney
              inputmode="numeric"
              min="1"
              placeholder="Amount"
              [(ngModel)]="form.amount"
            />

            @if (form.type === 'transfer') {
              <label class="sr-only" for="cmd-to">Destination account</label>
              <select id="cmd-to" name="cmdTo" class="cmd-pick" [(ngModel)]="form.toAccountId">
                <option value="">To account</option>
                @for (account of accounts(); track account.id) {
                  <option [value]="account.id">{{ account.name }}</option>
                }
              </select>
            } @else {
              <label class="sr-only" for="cmd-cat">Category</label>
              <select id="cmd-cat" name="cmdCat" class="cmd-pick" [(ngModel)]="form.categoryId">
                @for (category of selectableCategories(); track category.id) {
                  <option [value]="category.id">{{ category.name }}</option>
                }
              </select>
            }

            <label class="sr-only" for="cmd-acc">{{ form.type === 'transfer' ? 'From account' : 'Account' }}</label>
            <select id="cmd-acc" name="cmdAcc" class="cmd-pick" [(ngModel)]="form.accountId">
              @for (account of accounts(); track account.id) {
                <option [value]="account.id">{{ account.name }}</option>
              }
            </select>

            <button
              mat-flat-button
              type="submit"
              class="cmd-add"
              [disabled]="busy() || !canSave()"
            >
              <mat-icon>add</mat-icon>
              Add
            </button>
          </form>
          }
          @if (!formOpen() && error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }

          <div class="filters">
            <mat-form-field appearance="outline">
              <mat-label>Search note</mat-label>
              <input matInput [(ngModel)]="filters.q" (keyup.enter)="applyFilters()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Type</mat-label>
              <mat-select [(ngModel)]="filters.type" (selectionChange)="applyFilters()">
                <mat-option [value]="''">All</mat-option>
                <mat-option value="income">Income</mat-option>
                <mat-option value="expense">Expense</mat-option>
                <mat-option value="transfer">Transfer</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>From</mat-label>
              <input matInput type="date" [(ngModel)]="filters.from" (change)="applyFilters()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>To</mat-label>
              <input matInput type="date" [(ngModel)]="filters.to" (change)="applyFilters()" />
            </mat-form-field>
          </div>

          <ul class="list">
            @if (listState(); as state) {
              <fd-page-state
                [kind]="state"
                [title]="stateTitle()"
                [message]="stateMessage()"
                [rows]="'92,78,86,64'"
                (retry)="load()"
              />
            } @else {
            <!-- Desktop reads this as a table: mark, what, date, amount,
                 actions. A phone reads it as two stacked lines, which is the
                 part of the old layout that already worked. -->
            <li class="list-head" aria-hidden="true">
              <span class="cell mark"></span>
              <span class="cell what">What</span>
              <span class="cell date">Date</span>
              <span class="cell amount">Amount</span>
              <span class="cell actions"></span>
            </li>
            @for (tx of transactions(); track tx.id) {
              <li>
                <span class="cell mark">
                  @if (thumbs()[tx.id]; as thumb) {
                    <img class="thumb" [src]="thumb" alt="Receipt preview" loading="lazy" />
                  } @else if (thumbPending().has(tx.id)) {
                    <span class="thumb thumb-loading" role="img" aria-label="Receipt loading"></span>
                  } @else {
                    <span class="dot" [style.background]="tx.category?.color || '#90a4ae'"></span>
                  }
                </span>
                <div class="cell what">
                  <strong>{{ tx.category?.name || (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized') }}</strong>
                  <span class="meta">
                    <span class="mobile-date">{{ tx.occurredOn | date: 'mediumDate' }} · </span>
                    {{ tx.account.name }}
                    @if (tx.toAccount) {
                      → {{ tx.toAccount.name }}
                    }
                    @if (tx.note) {
                      · {{ tx.note }}
                    }
                  </span>
                </div>
                <span class="cell date">{{ tx.occurredOn | date: 'mediumDate' }}</span>
                <span
                  class="cell amount"
                  [class.income]="tx.type === 'income'"
                  [class.expense]="tx.type === 'expense'"
                  [class.transfer]="tx.type === 'transfer'"
                >
                  {{ tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : '' }}{{ tx.amountMinor | currencyMinor }}
                </span>
                <div class="cell actions">
                  <button mat-icon-button aria-label="Edit" (click)="startEdit(tx)">
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button
                    mat-icon-button
                    aria-label="Receipts"
                    (click)="togglePanel(tx)"
                  >
                    <mat-icon>receipt_long</mat-icon>
                  </button>
                  @if (attachmentCount(tx.id) > 0) {
                    <span class="attach-count">{{ attachmentCount(tx.id) }}</span>
                  }
                  <button mat-icon-button aria-label="Delete" (click)="remove(tx)">
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
                @if (panelTx() === tx.id) {
                  <div class="receipt-panel">
                    <div class="receipt-head">
                      <strong>Receipts</strong>
                      <input
                        #receiptInput
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                        hidden
                        (change)="uploadReceipt($event, tx.id)"
                      />
                      <button
                        mat-stroked-button
                        type="button"
                        [disabled]="uploadBusy()"
                        (click)="receiptInput.click()"
                      >
                        <mat-icon>upload_file</mat-icon>
                        Attach
                      </button>
                    </div>
                    @if (receiptError(); as err) {
                      <p class="error">{{ err }}</p>
                    }
                    @if (panelLoading()) {
                      <p class="meta">Loading…</p>
                    } @else {
                      <ul class="receipt-list">
                        @for (att of panelAttachments(); track att.id) {
                          <li>
                            <button
                              mat-button
                              type="button"
                              class="receipt-name"
                              (click)="openReceipt(att)"
                            >
                              <mat-icon>{{ att.mimeType === 'application/pdf' ? 'picture_as_pdf' : 'image' }}</mat-icon>
                              {{ att.filename }}
                            </button>
                            <span class="meta">{{ att.sizeBytes | number }} bytes</span>
                            <button
                              mat-icon-button
                              aria-label="Delete receipt"
                              (click)="removeReceipt(att)"
                            >
                              <mat-icon>delete_outline</mat-icon>
                            </button>
                          </li>
                        } @empty {
                          <li class="meta">No receipts yet.</li>
                        }
                      </ul>
                    }
                  </div>
                }
              </li>
            } @empty {
              <li class="empty">No transactions match yet.</li>
            }
            }
          </ul>

          @if (!listState()) {
          <div class="pager">
            <button mat-button [disabled]="page() <= 1" (click)="go(page() - 1)">
              Previous
            </button>
            <span>Page {{ page() }} of {{ totalPages() }}</span>
            <button mat-button [disabled]="page() >= totalPages()" (click)="go(page() + 1)">
              Next
            </button>
          </div>
          }
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-header>
          <mat-card-title>CSV import / export</mat-card-title>
          <mat-card-subtitle>
            Columns: date, type, amount_minor, account, category, to_account, note
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <div class="row">
            <button mat-stroked-button type="button" (click)="exportCsv()">
              <mat-icon>download</mat-icon>
              Export CSV
            </button>
            <input
              #fileInput
              type="file"
              accept=".csv,text/csv"
              hidden
              (change)="importCsv($event)"
            />
            <button
              mat-flat-button
              type="button"
              [disabled]="noAccounts()"
              [attr.title]="noAccounts() ? 'Set up an account first before importing transactions' : null"
              (click)="fileInput.click()"
            >
              <mat-icon>upload</mat-icon>
              Import CSV
            </button>
            @if (importResult(); as r) {
              <span class="meta">
                Imported {{ r.imported }}, skipped {{ r.skipped }}@if (r.errors.length) {
                  , {{ r.errors.length }} error(s)
                }
              </span>
            }
          </div>
          @if (importResult()?.errors?.length) {
            <ul class="import-errors">
              @for (e of importResult()!.errors.slice(0, 20); track e.line) {
                <li>Line {{ e.line }}: {{ e.message }}</li>
              }
            </ul>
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
      .setup-account .mat-mdc-card-content {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 14px 18px;
        padding: 18px 20px;
      }
      .setup-mark {
        display: grid;
        place-items: center;
        flex: none;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: color-mix(in srgb, var(--fd-marigold) 22%, transparent);
        color: var(--fd-pine);
      }
      :host-context(html.dark) .setup-mark {
        color: var(--fd-marigold);
      }
      .setup-copy {
        flex: 1 1 260px;
        min-width: 0;
      }
      .setup-copy strong {
        display: block;
        font-family: var(--fd-font-display);
        font-size: 1.08rem;
        font-weight: 600;
        color: var(--fd-ink);
      }
      .setup-copy p {
        margin: 3px 0 0;
        font-size: 0.88rem;
        line-height: 1.45;
        color: var(--fd-ink-soft);
      }
      .setup-action {
        flex: none;
      }
      .toggles {
        margin-bottom: 0.75rem;
      }
      /* The one line that names what each toggle choice means. Always
         visible: it is short and it is the exact place users get lost. */
      .toggle-helper {
        margin: -0.4rem 0 0.75rem;
        font-size: 0.8rem;
        color: var(--fd-ink-soft);
      }
      .cmd-helper {
        flex-basis: 100%;
        margin: 0;
      }
      .row,
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: flex-start;
      }
      .row mat-form-field,
      .filters mat-form-field {
        flex: 1 1 160px;
      }
      .row .amount {
        flex: 0 1 160px;
      }
      // ---------------------------------------------------------------------
      // Command bar: the everyday entry is one line, not a 250px form card.
      // ---------------------------------------------------------------------
      .cmd {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
        margin: 0 0 1rem;
        padding: 0.5rem;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 12px;
        background: var(--fd-surface);
      }
      .cmd-seg {
        display: inline-flex;
        padding: 2px;
        border-radius: 9px;
        background: var(--fd-surface-2);
      }
      .cmd-seg button {
        padding: 0.42rem 0.7rem;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--fd-ink-soft);
        font: inherit;
        font-size: 0.84rem;
        font-weight: 500;
        cursor: pointer;
      }
      .cmd-seg button.on {
        background: var(--fd-surface);
        color: var(--fd-ink);
        font-weight: 600;
        /* Brand book: flat controls, no drop shadow on the active chip. */
        box-shadow: none;
      }
      .cmd-amount,
      .cmd-pick {
        height: 40px;
        padding: 0 0.6rem;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 9px;
        background: var(--fd-surface);
        color: var(--fd-ink);
        font: inherit;
      }
      .cmd-amount {
        flex: 1 1 120px;
        min-width: 0;
        font-variant-numeric: tabular-nums;
      }
      .cmd-pick {
        flex: 0 1 150px;
        min-width: 0;
      }
      .cmd-amount:focus,
      .cmd-pick:focus {
        outline: 2px solid var(--fd-ring, var(--fd-pine));
        outline-offset: 1px;
      }
      .cmd-add {
        flex: 0 0 auto;
        height: 40px;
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
      .list {
        list-style: none;
        padding: 0;
        margin: 0.5rem 0 1rem;
      }
      .list li {
        display: grid;
        /* Fixed tracks, because the header row must line up with the data
           rows. The actions track holds three 36px buttons plus the receipt
           badge, so it is sized for that and nothing wider. */
        grid-template-columns: 20px minmax(0, 1fr) 128px 132px 136px;
        grid-template-areas: 'mark what date amount actions';
        align-items: center;
        column-gap: 0.75rem;
        padding: 0.7rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .cell {
        min-width: 0;
      }
      .cell.mark {
        grid-area: mark;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .cell.what {
        grid-area: what;
      }
      .cell.date {
        grid-area: date;
        font-size: 0.84rem;
        color: var(--mat-sys-on-surface-variant);
        white-space: nowrap;
      }
      .cell.amount {
        grid-area: amount;
        justify-self: end;
        text-align: right;
        font-variant-numeric: tabular-nums;
        font-weight: 600;
        white-space: nowrap;
      }
      .cell.actions {
        grid-area: actions;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 0.1rem;
        /* The table is for reading; actions appear when the pointer or the
           caret arrives, so eight icons do not outshout the numbers. */
        opacity: 0;
        transition: opacity 120ms ease;
      }
      .cell.actions .mat-mdc-icon-button {
        width: 36px;
        height: 36px;
        min-width: 36px;
        min-height: 36px;
        padding: 0;
      }
      .cell.actions .mat-mdc-icon-button mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      .list li:hover .cell.actions,
      .list li:focus-within .cell.actions {
        opacity: 1;
      }
      /* A phone has no hover, so the actions stay on screen there. */
      @media (hover: none) {
        .cell.actions {
          opacity: 1;
        }
      }
      /* The header row labels the columns once; it is not a transaction. */
      .list li.list-head {
        padding: 0 0 0.4rem;
        border-bottom: 1px solid var(--mat-sys-outline);
      }
      .list li.list-head .cell {
        font-size: 0.72rem;
        color: var(--fd-ink-soft);
      }
      .mobile-date {
        display: none;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
      }
      .thumb {
        width: 36px;
        height: 36px;
        border-radius: 8px;
        object-fit: cover;
        flex: none;
        border: 1px solid var(--mat-sys-outline-variant);
      }
      /* A receipt that is downloading keeps the row's shape instead of
         collapsing to a dot and then growing again. */
      .thumb-loading {
        display: block;
        background: var(--fd-surface-2);
        animation: thumb-pulse 1.2s ease-in-out infinite;
      }
      @keyframes thumb-pulse {
        0%,
        100% {
          opacity: 1;
        }
        50% {
          opacity: 0.55;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .thumb-loading {
          animation: none;
        }
      }
      .attach-count {
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        margin: 0 0.15rem 0 0;
        border-radius: 10px;
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
        font-size: 0.7rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .receipt-panel {
        grid-column: 1 / -1;
        border: 1px solid var(--mat-sys-outline-variant);
        border-radius: 10px;
        padding: 0.6rem 0.75rem;
        margin: 0.25rem 0 0.5rem;
        display: grid;
        gap: 0.35rem;
      }
      .receipt-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .receipt-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 0.15rem;
      }
      .receipt-list li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0;
        border: none;
        min-width: 0;
      }
      .receipt-name {
        flex: 1 1 auto;
        min-width: 0;
        justify-content: flex-start;
      }
      .receipt-name .mat-mdc-button-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .receipt-name mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .meta {
        display: block;
        font-size: 0.78rem;
        color: var(--mat-sys-on-surface-variant);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cell.amount.income {
        color: var(--fd-good);
      }
      .cell.amount.expense {
        color: var(--fd-brick);
      }
      .cell.amount.transfer {
        color: var(--mat-sys-on-surface-variant);
      }
      /* The empty row is a single sentence, not a five-column record: give it
         the full width and centre it like the pager beneath it. */
      .list li.empty {
        display: flex;
        justify-content: center;
        font-size: 0.9rem;
      }
      .pager {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 1rem;
      }
      .error {
        color: var(--mat-sys-error);
        margin: 0.5rem 0 0;
      }
      .import-errors {
        margin: 0.5rem 0 0;
        padding-left: 1.25rem;
        color: var(--mat-sys-error);
        font-size: 0.82rem;
      }
      @media (max-width: 640px) {
        /* One control per line: at 375px a select sharing a row with the Add
           button has room for about six characters, which turns
           "Entertainment" into "Enter...". */
        .cmd {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 0.4rem;
        }
        .cmd-seg {
          grid-column: 1 / -1;
        }
        .cmd-seg button {
          flex: 1 1 0;
          height: 40px;
          font-size: 0.9rem;
        }
        .cmd-amount {
          grid-column: 1 / -1;
          height: 48px;
          font-size: 16px;
        }
        #cmd-cat,
        #cmd-to {
          grid-column: 1 / -1;
        }
        .cmd-pick {
          width: 100%;
          height: 44px;
          font-size: 16px;
          /* A native select reserves room for its arrow; trimming the left
             padding buys two more characters before a name truncates. */
          padding: 0 0.35rem;
          text-overflow: ellipsis;
        }
        .cmd-add {
          grid-column: 2;
          height: 44px;
        }
        .row,
        .filters {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 0.6rem;
        }
        .row mat-form-field,
        .filters mat-form-field {
          flex: initial;
          width: 100%;
        }
        .row mat-form-field.amount {
          grid-column: 1 / -1;
          flex: initial;
        }
        .row .form-actions {
          grid-column: 1 / -1;
          margin-left: 0;
          width: 100%;
          gap: 0.5rem;
        }
        .form-actions .mat-mdc-button-base {
          flex: 1 1 0;
          height: 48px;
        }
        .toggles {
          margin-bottom: 0.85rem;
        }
        .list li {
          display: grid;
          grid-template-columns: 20px minmax(0, 1fr) auto;
          grid-template-areas:
            'mark what amount'
            'mark what actions';
          align-items: start;
          column-gap: 0.75rem;
          row-gap: 0.15rem;
          padding: 0.85rem 0;
        }
        /* Columns are a reading order for a wide screen; a phone gets the
           same facts as two stacked lines, date folded into the meta line. */
        .list li.list-head {
          display: none;
        }
        .cell.mark {
          align-self: start;
          padding-top: 0.15rem;
        }
        .cell.what {
          grid-row: 1 / span 2;
        }
        .cell.date {
          display: none;
        }
        .mobile-date {
          display: inline;
        }
        .cell.amount {
          align-self: start;
        }
        .cell.actions {
          align-self: end;
          gap: 0;
          margin-top: 0.15rem;
          opacity: 1;
          transition: none;
        }
        .cell.what strong {
          font-size: 0.9rem;
          line-height: 1.3;
        }
        .meta {
          white-space: normal;
          overflow-wrap: anywhere;
          line-height: 1.4;
        }
        .cell.amount {
          font-size: 0.95rem;
          text-align: right;
          white-space: nowrap;
        }
        .cell.actions {
          justify-self: end;
        }
        .cell.actions .mat-mdc-icon-button {
          width: 38px;
          height: 38px;
          min-width: 38px;
          min-height: 38px;
          padding: 0;
        }
        .cell.actions .mat-mdc-icon-button mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }
        .receipt-panel {
          grid-column: 1 / -1;
          padding: 0.55rem 0.65rem;
          margin-top: 0.5rem;
        }
        .list li.empty {
          display: flex;
          justify-content: center;
        }
        .receipt-list li {
          display: flex;
          flex-wrap: wrap;
          row-gap: 0;
        }
        .receipt-list .meta {
          flex-basis: 100%;
        }
        .receipt-head {
          flex-wrap: wrap;
        }
        .pager {
          gap: 0.5rem;
          font-size: 0.85rem;
        }
      }
    `,
  ],
})
export class Transactions implements OnDestroy {
  private readonly txApi = inject(TransactionsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly attachmentsApi = inject(AttachmentsApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly onboarding = inject(Onboarding);

  readonly accounts = signal<Account[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly transactions = signal<Transaction[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = 20;
  /** First meaningful load only: later filter changes must not flash a skeleton. */
  readonly listLoading = signal(true);
  readonly listError = signal<string | null>(null);
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize)),
  );
  readonly listState = computed<'loading' | 'error' | null>(() => {
    if (this.listError()) {
      return 'error';
    }
    return this.listLoading() ? 'loading' : null;
  });
  readonly stateTitle = computed(() => {
    if (this.listError()) {
      return "Couldn't load your ledger";
    }
    return this.listLoading() ? 'Loading your ledger' : '';
  });
  readonly stateMessage = computed(() =>
    this.listError()
      ? 'The server did not answer. Your transactions have not changed.'
      : 'Fetching the latest transactions, accounts and categories.',
  );
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly importResult = signal<ImportResult | null>(null);

  /**
   * True when the form holds everything the server will demand. A plain
   * method, not a computed: the form is a mutable ngModel object, not a
   * signal, so a computed would cache its first value forever.
   */
  canSave(): boolean {
    return (
      !!this.form.amount &&
      Number(this.form.amount) > 0 &&
      !!this.form.accountId &&
      (this.form.type === 'transfer'
        ? !!this.form.toAccountId
        : !!this.form.categoryId)
    );
  }
  readonly panelTx = signal<string | null>(null);
  readonly panelLoading = signal(false);
  readonly uploadBusy = signal(false);
  readonly receiptError = signal<string | null>(null);
  readonly panelAttachments = signal<Attachment[]>([]);
  readonly thumbs = signal<Record<string, string>>({});
  /** Ids whose receipt image is known to exist but has not arrived yet. */
  readonly thumbPending = signal<ReadonlySet<string>>(new Set());
  readonly counts = signal<Record<string, number>>({});
  readonly editingId = signal<string | null>(null);
  /** The form card is paperwork; it opens from the page head or the dock. */
  readonly formOpen = signal(false);

  selectableCategories(): Category[] {
    return this.categories().filter((c) => c.type === this.form.type);
  }

  filters = { q: '', type: '' as TransactionType | '', from: '', to: '' };

  form = {
    type: 'expense' as TransactionType,
    amount: null as number | null,
    accountId: '',
    toAccountId: '',
    categoryId: '',
    occurredOn: new Date().toISOString().slice(0, 10),
    note: '',
  };

  /**
   * A transaction needs an account to belong to. With zero accounts the
   * account select is an empty box and every save ends in a 400, so the page
   * must send the user to set one up first instead of offering a form that
   * cannot work. Unknown (not yet loaded) and unreachable (the request failed)
   * are not the same as empty: the gate only opens on a successful answer that
   * really held zero accounts. A failed request shows the normal error state
   * with Try again, never "set up an account first" to someone who has one.
   */
  readonly noAccounts = signal(false);

  constructor() {
    this.accountsApi.list().subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.noAccounts.set(accounts.length === 0);
        this.form.accountId = accounts[0]?.id ?? '';
        // Before accounts arrive the page head offered Add transaction; with
        // zero accounts that action cannot work, so it becomes account setup.
        if (accounts.length === 0) {
          this.actions.set({ label: 'Add an account', icon: 'add', run: () => this.goToAccounts() });
        } else {
          this.actions.set({ label: 'Add transaction', icon: 'add', run: () => this.openForm() });
        }
      },
      // Leave noAccounts false: an unanswered request proves nothing about
      // how many accounts exist.
    });
    this.categoriesApi.list().subscribe((categories) => {
      this.categories.set(categories);
      this.syncCategory();
    });
    // The URL is the state: a filtered ledger comes back on reload, can be
    // bookmarked, and the back button undoes a filter instead of leaving.
    // The first emission repeats the snapshot, so it is read once and skipped
    // in the stream; later changes drive the load.
    this.readUrl(this.route.snapshot.queryParamMap);
    if (this.route.snapshot.queryParamMap.get('add')) {
      this.openForm();
    }
    this.load();
    this.route.queryParamMap
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe((params) => {
        // `add` is not a view: the dock's centre + changes only that flag, and
        // readUrl correctly reports "nothing to reload". So it is read before
        // the early return, or the button would be dead on this very page.
        const wantAdd = params.has('add');
        if (this.readUrl(params)) {
          this.load();
        }
        if (wantAdd) {
          this.openForm();
        } else {
          // Back out of ?add=1 must close the form, not leave it orphaned.
          this.formOpen.set(false);
        }
      });
    this.actions.set({
      label: 'Add transaction',
      icon: 'add',
      run: () => this.openForm(),
    });
  }

  goToAccounts(): void {
    void this.router.navigate(['/accounts'], { queryParams: { add: 1 } });
  }

  ngOnDestroy(): void {
    this.actions.clear();
    this.revokeThumbs();
  }

  /** @returns true when the URL held a different view than the one on screen. */
  private readUrl(params: ParamMap): boolean {
    const page = Math.max(1, Number(params.get('page')) || 1);
    const next = {
      q: params.get('q') ?? '',
      type: (params.get('type') ?? '') as TransactionType | '',
      from: params.get('from') ?? '',
      to: params.get('to') ?? '',
    };
    const changed = page !== this.page() || next.q !== this.filters.q ||
      next.type !== this.filters.type || next.from !== this.filters.from ||
      next.to !== this.filters.to;
    this.filters = next;
    this.page.set(page);
    return changed;
  }

  /** Writes the current view into the URL, which then drives the load. */
  private syncUrl(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.filters.q || null,
        type: this.filters.type || null,
        from: this.filters.from || null,
        to: this.filters.to || null,
        page: this.page() > 1 ? this.page() : null,
        add: null,
      },
      queryParamsHandling: 'merge',
      // A new history entry per filter change is the point: Back undoes the
      // filter. The subscriber sees the same values it already holds, so the
      // entry it adds does not trigger a second load.
      replaceUrl: false,
    });
  }

  private openForm(): void {
    if (this.noAccounts()) {
      this.goToAccounts();
      return;
    }
    this.formOpen.set(true);
    // The quick-add form is the first thing on the page; focus it so a
    // keyboard user lands in the amount field rather than at the top.
    // After the card is rendered, not before: the input does not exist yet.
    setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>('input[name=amount]');
      el?.focus();
    }, 60);
  }

  setType(type: TransactionType): void {
    this.form.type = type;
    // Clear the field the new type does not use, so an edited row never
    // carries an account or category from its previous type into the save.
    if (type === 'transfer') {
      this.form.categoryId = '';
    } else {
      this.form.toAccountId = '';
    }
    this.syncCategory();
  }

  private syncCategory(): void {
    const options = this.selectableCategories();
    if (!options.some((c) => c.id === this.form.categoryId)) {
      this.form.categoryId = options[0]?.id ?? '';
    }
  }

  load(): void {
    this.listLoading.set(this.transactions().length === 0);
    this.listError.set(null);
    this.txApi
      .list({
        page: this.page(),
        limit: this.pageSize,
        q: this.filters.q || undefined,
        type: this.filters.type || undefined,
        from: this.filters.from || undefined,
        to: this.filters.to || undefined,
      })
      .subscribe({
        next: (res) => {
          this.listLoading.set(false);
          this.transactions.set(res.items);
          this.total.set(res.total);
          this.refreshReceiptIndex(res.items);
        },
        error: () => {
          this.listLoading.set(false);
          // The rows stay in the signal, but the template shows the error
          // panel instead of the list: stale rows under a failure banner read
          // as "this is the current result". The panel says nothing changed
          // and offers Try again.
          this.listError.set('load-failed');
        },
      });
  }

  go(page: number): void {
    this.page.set(page);
    this.syncUrl();
    this.load();
  }

  /** Every filter change lands in the URL, which reloads the list. */
  applyFilters(): void {
    this.page.set(1);
    this.syncUrl();
    this.load();
  }

  /**
   * The command bar saves through the same path as the full form, then puts
   * the cursor back in the amount so a second entry costs no click. The
   * category and account keep their values: repeating "lunch, 25k" is the
   * common case.
   */
  quickAdd(): void {
    if (!this.form.amount || this.busy() || this.noAccounts()) {
      return;
    }
    this.create();
    setTimeout(() => {
      const el = document.getElementById('cmd-amount') as HTMLInputElement | null;
      el?.focus();
    }, 400);
  }

  create(): void {
    const amount = Math.round(Number(this.form.amount) || 0);
    if (amount <= 0 || !this.form.accountId || this.busy() || this.noAccounts()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const isTransfer = this.form.type === 'transfer';
    const editingId = this.editingId();
    // An edited transaction may change type, so stale ids from the other type
    // must be cleared: sending '' for toAccountId fails UUID validation, and
    // sending a category on a transfer is rejected as "transfers cannot have a
    // category". The API clears the field it does not use when it is absent.
    const payload = {
      type: this.form.type,
      amountMinor: amount,
      accountId: this.form.accountId,
      occurredOn: this.form.occurredOn,
      note: editingId ? (this.form.note ?? '') : this.form.note || undefined,
      ...(isTransfer
        ? { toAccountId: this.form.toAccountId || undefined }
        : { categoryId: this.form.categoryId || undefined }),
    };
    const request$ = editingId
      ? this.txApi.update(editingId, payload)
      : this.txApi.create(payload);
    request$.subscribe({
      next: () => {
        this.busy.set(false);
        this.resetForm();
        // The reset blanks the category, and an empty select looks broken and
        // fails the next save with "categoryId is required". Refill it from
        // the first category that fits the reset type.
        this.syncCategory();
        this.editingId.set(null);
        this.formOpen.set(false);
        this.page.set(1);
        this.syncUrl();
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'Could not save the transaction.');
      },
    });
  }

  /** Returns the form to its blank quick-add state. */
  private resetForm(): void {
    this.form.type = 'expense';
    this.form.amount = null;
    this.form.accountId = this.accounts()[0]?.id ?? '';
    this.form.toAccountId = '';
    this.form.categoryId = '';
    this.form.occurredOn = new Date().toISOString().slice(0, 10);
    this.form.note = '';
  }

  startEdit(tx: Transaction): void {
    this.editingId.set(tx.id);
    this.error.set(null);
    this.formOpen.set(true);
    this.form.type = tx.type;
    this.form.amount = Number(tx.amountMinor);
    this.form.accountId = tx.accountId;
    this.form.toAccountId = tx.toAccountId ?? '';
    this.form.categoryId = tx.categoryId ?? '';
    this.form.occurredOn = tx.occurredOn.slice(0, 10);
    this.form.note = tx.note ?? '';
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.error.set(null);
    this.formOpen.set(false);
    this.resetForm();
    this.syncCategory();
    // `?add=1` opened this form; closing it must drop the flag, or a reload
    // pops the form back open after the user said no.
    if (this.route.snapshot.queryParamMap.get('add')) {
      this.syncUrl();
    }
  }

  remove(tx: Transaction): void {
    if (this.editingId() === tx.id) {
      this.cancelEdit();
    }
    // The row leaves the list at once and the delete waits for the undo
    // window to close, so the answer to "did I mean that?" costs one click
    // and needs no re-entry of the row.
    const index = this.transactions().indexOf(tx);
    this.transactions.set(this.transactions().filter((row) => row.id !== tx.id));
    this.total.update((n) => Math.max(0, n - 1));
    this.feedback.offer(
      'Transaction deleted',
      () => this.txApi.remove(tx.id),
      () => {
        const rows = [...this.transactions()];
        rows.splice(Math.max(0, index), 0, tx);
        this.transactions.set(rows);
        this.total.update((n) => n + 1);
      },
      () => this.load(),
    );
  }

  attachmentCount(txId: string): number {
    return this.counts()[txId] ?? 0;
  }

  togglePanel(tx: Transaction | string): void {
    const txId = typeof tx === 'string' ? tx : tx.id;
    if (this.panelTx() === txId) {
      this.panelTx.set(null);
      return;
    }
    this.panelTx.set(txId);
    this.receiptError.set(null);
    this.panelLoading.set(true);
    this.attachmentsApi.list(txId).subscribe({
      next: (rows) => {
        this.panelAttachments.set(rows);
        this.panelLoading.set(false);
        this.applyCounts(txId, rows.length);
      },
      error: () => {
        this.panelLoading.set(false);
        this.receiptError.set('Could not load receipts.');
      },
    });
  }

  uploadReceipt(event: Event, txId: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.uploadBusy()) {
      return;
    }
    this.uploadBusy.set(true);
    this.receiptError.set(null);
    this.attachmentsApi.upload(txId, file).subscribe({
      next: () => {
        this.uploadBusy.set(false);
        this.attachmentsApi.list(txId).subscribe({
          next: (rows) => {
            this.panelAttachments.set(rows);
            this.applyCounts(txId, rows.length);
            this.refreshReceiptIndex(this.transactions());
          },
          error: () => this.receiptError.set('Could not refresh receipts.'),
        });
      },
      error: (err) => {
        this.uploadBusy.set(false);
        this.receiptError.set(
          err?.status === 413
            ? 'File is larger than 5 MB.'
            : err?.error?.message ?? 'Could not attach the file.',
        );
      },
    });
  }

  removeReceipt(att: Attachment): void {
    if (!confirm(`Remove receipt "${att.filename}"?`)) {
      return;
    }
    this.attachmentsApi.remove(att.id).subscribe(() => {
      const remaining = this.panelAttachments().filter((a) => a.id !== att.id);
      this.panelAttachments.set(remaining);
      this.applyCounts(att.transactionId, remaining.length);
      if (att.mimeType.startsWith('image/')) {
        this.refreshReceiptIndex(this.transactions());
      }
    });
  }

  openReceipt(att: Attachment): void {
    this.attachmentsApi.download(att.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => this.receiptError.set('Could not open the receipt.'),
    });
  }

  private applyCounts(txId: string | null, count: number): void {
    if (!txId) {
      return;
    }
    this.counts.update((map) => ({ ...map, [txId]: count }));
  }

  /** Loads the newest image receipt per visible transaction for the ledger thumbnails. */
  private refreshReceiptIndex(items: Transaction[]): void {
    const ids = items.map((t) => t.id);
    if (ids.length === 0) {
      this.thumbs.set({});
      this.counts.set({});
      return;
    }
    // Object URLs live until they are revoked, so a page turn would leak one
    // blob per visible receipt per load. Clear the previous page's first.
    this.revokeThumbs();
    this.attachmentsApi.list().subscribe(async (rows) => {
      const counts: Record<string, number> = {};
      for (const row of rows) {
        if (row.transactionId) {
          counts[row.transactionId] = (counts[row.transactionId] ?? 0) + 1;
        }
      }
      const thumbs: Record<string, string> = {};
      // Rows with an image get a placeholder while their thumbnail downloads.
      // A row that simply has no receipt keeps the plain colour dot, so the
      // list does not flicker grey boxes on every load.
      const pending = new Set<string>(
        ids.filter((id) =>
          rows.some((r) => r.transactionId === id && r.mimeType.startsWith('image/')),
        ),
      );
      this.thumbPending.set(pending);
      await Promise.all(
        ids.map(async (id) => {
          const img = rows.find(
            (r) => r.transactionId === id && r.mimeType.startsWith('image/'),
          );
          if (img) {
            try {
              thumbs[id] = await this.attachmentsApi.downloadAsObjectUrl(img.id);
            } catch {
              /* Thumbnails are decorative; the row still works without one. */
            }
          }
        }),
      );
      this.counts.set(counts);
      this.thumbs.set(thumbs);
      this.thumbPending.set(new Set());
    });
  }

  /** Frees the object URLs behind the receipt thumbnails of the last page. */
  private revokeThumbs(): void {
    for (const url of Object.values(this.thumbs())) {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    }
    this.thumbs.set({});
    this.thumbPending.set(new Set());
  }

  exportCsv(): void {
    this.txApi
      .exportCsv({
        q: this.filters.q || undefined,
        type: this.filters.type || undefined,
        from: this.filters.from || undefined,
        to: this.filters.to || undefined,
      })
      .subscribe({
        next: (csv) => {
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'transactions.csv';
          a.click();
          URL.revokeObjectURL(url);
        },
        error: () => this.error.set('Could not export transactions.'),
      });
  }

  importCsv(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || this.noAccounts()) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.txApi.importCsv(String(reader.result ?? '')).subscribe({
        next: (result) => {
          this.importResult.set(result);
          this.page.set(1);
          this.load();
        },
        error: (err) =>
          this.error.set(err?.error?.message ?? 'Could not import the CSV file.'),
      });
    };
    reader.readAsText(file);
    input.value = '';
  }
}
