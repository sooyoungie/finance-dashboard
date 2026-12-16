import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { TypeToggle } from '../../shared/type-toggle';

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
    TypeToggle,
  ],
  template: `
    <div class="page">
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

          <form class="row" (ngSubmit)="create()">
            <mat-form-field appearance="outline" class="amount">
              <mat-label>Amount (IDR)</mat-label>
              <input
                matInput
                name="amount"
                type="number"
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
              @if (editingId()) {
                <button mat-stroked-button type="button" class="cancel" [disabled]="busy()" (click)="cancelEdit()">
                  Cancel
                </button>
              }
              <button mat-flat-button type="submit" class="save" [disabled]="busy()">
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

      <mat-card>
        <mat-card-header>
          <mat-card-title>History</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <div class="filters">
            <mat-form-field appearance="outline">
              <mat-label>Search note</mat-label>
              <input matInput [(ngModel)]="filters.q" (keyup.enter)="load()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Type</mat-label>
              <mat-select [(ngModel)]="filters.type" (selectionChange)="load()">
                <mat-option [value]="''">All</mat-option>
                <mat-option value="income">Income</mat-option>
                <mat-option value="expense">Expense</mat-option>
                <mat-option value="transfer">Transfer</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>From</mat-label>
              <input matInput type="date" [(ngModel)]="filters.from" (change)="load()" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>To</mat-label>
              <input matInput type="date" [(ngModel)]="filters.to" (change)="load()" />
            </mat-form-field>
          </div>

          <ul class="list">
            @for (tx of transactions(); track tx.id) {
              <li>
                <div class="left">
                  @if (thumbs()[tx.id]; as thumb) {
                    <img class="thumb" [src]="thumb" alt="Receipt preview" loading="lazy" />
                  } @else {
                    <span class="dot" [style.background]="tx.category?.color || '#90a4ae'"></span>
                  }
                  <div>
                    <strong>{{ tx.category?.name || (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized') }}</strong>
                    <span class="meta">
                      {{ tx.occurredOn | date: 'mediumDate' }} ·
                      {{ tx.account.name }}
                      @if (tx.toAccount) {
                        → {{ tx.toAccount.name }}
                      }
                      @if (tx.note) {
                        · {{ tx.note }}
                      }
                    </span>
                  </div>
                </div>
                <div class="right">
                  <span
                    class="amount"
                    [class.income]="tx.type === 'income'"
                    [class.transfer]="tx.type === 'transfer'"
                  >
                    {{ tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : '' }}{{ tx.amountMinor | currencyMinor }}
                  </span>
                  <div class="actions">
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
          </ul>

          <div class="pager">
            <button mat-button [disabled]="page() <= 1" (click)="go(page() - 1)">
              Previous
            </button>
            <span>Page {{ page() }} of {{ totalPages() }}</span>
            <button mat-button [disabled]="page() >= totalPages()" (click)="go(page() + 1)">
              Next
            </button>
          </div>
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
            <button mat-flat-button type="button" (click)="fileInput.click()">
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
      .toggles {
        margin-bottom: 0.75rem;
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
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        padding: 0.6rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
        flex-wrap: wrap;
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
      .thumb {
        width: 36px;
        height: 36px;
        border-radius: 8px;
        object-fit: cover;
        flex: none;
        border: 1px solid var(--mat-sys-outline-variant);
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
        flex: 1 1 100%;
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
      .right {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex: none;
        margin-left: auto;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 0.1rem;
        flex: none;
      }
      .amount {
        font-variant-numeric: tabular-nums;
        font-weight: 600;
      }
      .amount.income {
        color: #2e7d32;
      }
      .amount.transfer {
        color: var(--mat-sys-on-surface-variant);
      }
      .empty {
        color: var(--mat-sys-on-surface-variant);
        justify-content: center;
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
          grid-template-columns: minmax(0, 1fr) auto;
          grid-template-areas:
            'main amount'
            'main actions';
          align-items: start;
          column-gap: 0.75rem;
          row-gap: 0.15rem;
          padding: 0.85rem 0;
        }
        .left {
          grid-area: main;
          gap: 0.55rem;
          align-self: center;
        }
        .left strong {
          font-size: 0.9rem;
          line-height: 1.3;
        }
        .meta {
          white-space: normal;
          overflow-wrap: anywhere;
          line-height: 1.4;
        }
        .right {
          display: contents;
        }
        .right .amount {
          grid-area: amount;
          justify-self: end;
          align-self: start;
          font-size: 0.95rem;
          text-align: right;
          white-space: nowrap;
        }
        .actions {
          grid-area: actions;
          justify-self: end;
          align-self: end;
          gap: 0;
          margin-top: 0.15rem;
        }
        .actions .mat-mdc-icon-button {
          width: 38px;
          height: 38px;
          min-width: 38px;
          min-height: 38px;
          padding: 0;
        }
        .actions .mat-mdc-icon-button mat-icon {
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
export class Transactions {
  private readonly txApi = inject(TransactionsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly attachmentsApi = inject(AttachmentsApi);

  readonly accounts = signal<Account[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly transactions = signal<Transaction[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.pageSize)),
  );
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly importResult = signal<ImportResult | null>(null);
  readonly panelTx = signal<string | null>(null);
  readonly panelLoading = signal(false);
  readonly uploadBusy = signal(false);
  readonly receiptError = signal<string | null>(null);
  readonly panelAttachments = signal<Attachment[]>([]);
  readonly thumbs = signal<Record<string, string>>({});
  readonly counts = signal<Record<string, number>>({});
  readonly editingId = signal<string | null>(null);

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

  load(): void {
    this.txApi
      .list({
        page: this.page(),
        limit: this.pageSize,
        q: this.filters.q || undefined,
        type: this.filters.type || undefined,
        from: this.filters.from || undefined,
        to: this.filters.to || undefined,
      })
      .subscribe((res) => {
        this.transactions.set(res.items);
        this.total.set(res.total);
        this.refreshReceiptIndex(res.items);
      });
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  create(): void {
    const amount = Math.round(Number(this.form.amount) || 0);
    if (amount <= 0 || !this.form.accountId || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const isTransfer = this.form.type === 'transfer';
    const editingId = this.editingId();
    const payload = {
      type: this.form.type,
      amountMinor: amount,
      accountId: this.form.accountId,
      occurredOn: this.form.occurredOn,
      note: editingId ? (this.form.note ?? '') : this.form.note || undefined,
      ...(isTransfer
        ? { toAccountId: this.form.toAccountId }
        : { categoryId: this.form.categoryId }),
    };
    const request$ = editingId
      ? this.txApi.update(editingId, payload)
      : this.txApi.create(payload);
    request$.subscribe({
      next: () => {
        this.busy.set(false);
        this.resetForm();
        this.editingId.set(null);
        this.page.set(1);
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
    this.resetForm();
    this.syncCategory();
  }

  remove(tx: Transaction): void {
    if (!confirm('Delete this transaction?')) {
      return;
    }
    if (this.editingId() === tx.id) {
      this.cancelEdit();
    }
    this.txApi.remove(tx.id).subscribe(() => this.load());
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
    this.attachmentsApi.list().subscribe(async (rows) => {
      const counts: Record<string, number> = {};
      for (const row of rows) {
        if (row.transactionId) {
          counts[row.transactionId] = (counts[row.transactionId] ?? 0) + 1;
        }
      }
      const thumbs: Record<string, string> = {};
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
    });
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
    if (!file) {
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
