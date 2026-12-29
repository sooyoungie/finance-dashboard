import { BillCalendar } from './bill-calendar';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { AccountsApi } from '../../core/api/accounts.api';
import {
  Account,
  Category,
  Frequency,
  Subscription,
  SubscriptionReminder,
} from '../../core/api/api.models';
import { CategoriesApi } from '../../core/api/categories.api';
import { SubscriptionsApi } from '../../core/api/subscriptions.api';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';
import {
  brandInitials,
  FEATURED_BRANDS,
  ServiceBrand,
  ServiceKind,
  serviceBrand,
} from '../../shared/service-brand';

const KIND_CATEGORIES: Record<ServiceKind, string[]> = {
  Streaming: ['entertainment', 'streaming'],
  Music: ['entertainment', 'music'],
  Software: ['utilities', 'software', 'productivity'],
  Cloud: ['utilities', 'software', 'cloud'],
  Gaming: ['entertainment', 'games', 'gaming'],
  Learning: ['education', 'learning'],
  Reading: ['entertainment', 'books', 'education'],
  Fitness: ['health', 'fitness', 'sport'],
  Security: ['utilities', 'software', 'security'],
};

@Component({
  selector: 'app-subscriptions',
  imports: [
    BillCalendar,
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    CurrencyMinorPipe,
    MoneyInput,
    PageState,
    FirstHint,
  ],
  template: `
    <div class="page subs-page">
      @if (!onboarding.hasHint('subscriptions')) {
        <fd-first-hint (ack)="onboarding.markHint('subscriptions')">
          A subscription is a recurring charge you can cancel. This page watches renewals.
        </fd-first-hint>
      }
      @if (!formOpen() && !loading() && !loadError()) {
        <app-bill-calendar [bills]="subscriptions()" [(selected)]="selectedDay" />
      }
      <section class="summary">
        <div class="summary-main">
          <p class="eyebrow">Recurring spend</p>
          <p class="total">
            {{ monthlyTotal() | currencyMinor }}
            <span>per month</span>
          </p>
          <p class="summary-note">
            {{ activeCount() }} active
            @if (subscriptions().length > activeCount()) {
              · {{ subscriptions().length - activeCount() }} paused
            }
          </p>
        </div>
        <div class="next-charge">
          <span class="next-label">Next charge</span>
          @if (nextRenewal(); as next) {
            <strong>{{ next.amountMinor | currencyMinor: next.currency }}</strong>
            <span class="next-meta">{{ next.name }} · {{ next.nextPaymentOn | date: 'd MMM' }}</span>
          } @else {
            <strong>—</strong>
            <span class="next-meta">Nothing scheduled</span>
          }
        </div>
      </section>

      @if (reminders(); as r) {
        @if (r.count > 0) {
          <div class="reminder">
            <mat-icon>notifications_active</mat-icon>
            <p>
              <strong>{{ r.count }} charge{{ r.count === 1 ? '' : 's' }}</strong>
              in the next {{ r.days }} days, totalling
              <b>{{ r.totalMinor | currencyMinor }}</b>
            </p>
          </div>
        }
      }

      <div class="layout">
        <section class="list">
          <header class="list-head">
            <h2>{{ selectedDay() ? (selectedDay() | date:'d MMM y') : 'Your subscriptions' }}</h2>
            @if (selectedDay()) { <button type="button" mat-button (click)="selectedDay.set('')">Show all</button> }
            <span class="count">{{ filtered().length }}</span>
          </header>

          <div class="cards">
            @if (loading()) {
              <fd-page-state kind="loading" title="Loading your subscriptions" rows="88,70,82" />
            } @else if (loadError()) {
              <fd-page-state
                kind="error"
                title="Could not load your subscriptions"
                message="The server did not answer. Nothing was cancelled or charged."
                (retry)="load()"
              />
            } @else {
            @for (sub of filtered(); track sub.id) {
              <article
                class="sub-card"
                [class.inactive]="!sub.isActive"
                [style.--brand]="brandColor(sub.name)"
              >
                <div class="sub-top">
                  <span class="logo">
                    @if (brand(sub.name)?.logo; as logo) {
                      <img [src]="logo" [alt]="sub.name + ' logo'" loading="lazy" />
                    } @else {
                      {{ initials(sub.name) }}
                    }
                  </span>
                  <div class="titles">
                    <h3>{{ sub.name }}</h3>
                    <p>{{ sub.categoryName || kind(sub.name) }}</p>
                  </div>
                  @if (sub.overdue) {
                    <span class="badge danger">Overdue</span>
                  } @else if (sub.dueSoon) {
                    <span class="badge warn">Due soon</span>
                  }
                  @if (!sub.isActive) {
                    <span class="badge">Paused</span>
                  }
                </div>

                <p class="amount">
                  {{ sub.amountMinor | currencyMinor: sub.currency }}
                  <span>{{ frequencyLabel(sub) }}</span>
                </p>

                <div class="facts">
                  <div>
                    <span>Next</span>
                    <strong>{{ sub.nextPaymentOn | date: 'd MMM' }}</strong>
                  </div>
                  <div>
                    <span>When</span>
                    <strong>{{ daysLabel(sub) }}</strong>
                  </div>
                  <div>
                    <span>Account</span>
                    <strong>{{ sub.accountName || '—' }}</strong>
                  </div>
                </div>

                @if (sub.notes) {
                  <p class="note">{{ sub.notes }}</p>
                }

                <div class="sub-actions">
                  <button
                    mat-button
                    type="button"
                    class="pay"
                    [disabled]="paying() === sub.id"
                    (click)="pay(sub)"
                  >
                    <mat-icon>check</mat-icon>
                    {{ paying() === sub.id ? 'Saving…' : 'Mark paid' }}
                  </button>
                  <button
                    mat-icon-button
                    type="button"
                    class="del"
                    aria-label="Delete subscription"
                    (click)="remove(sub)"
                  >
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
              </article>
            } @empty {
              <div class="empty">
                <mat-icon>subscriptions</mat-icon>
                <p>No subscriptions yet.</p>
                <span>Use Add a subscription and enter its amount to start tracking renewals.</span>
              </div>
            }
            }
          </div>
        </section>

        @if (formOpen()) {
        <aside class="create-wrap" id="new-subscription">
          <mat-card class="create-card">
            <div class="create-head">
              <div>
                <p class="eyebrow">New subscription</p>
                <h2>Add a service</h2>
              </div>
              <button
                mat-icon-button
                type="button"
                class="close"
                aria-label="Close the new subscription form"
                (click)="closeForm()"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <p class="form-sub">Pick a logo or type your own. Reminders arrive before the charge.</p>

            <div class="picker">
              @for (item of featured; track item.key) {
                <button
                  type="button"
                  class="pick"
                  [class.selected]="selected() === item.key"
                  (click)="pick(item)"
                >
                  <span class="pick-logo">
                    <img [src]="item.logo" [alt]="item.name + ' logo'" loading="lazy" />
                  </span>
                  <span class="pick-name">{{ item.short }}</span>
                </button>
              }
              <button
                type="button"
                class="pick"
                [class.selected]="selected() === 'custom'"
                (click)="pickCustom()"
              >
                <span class="pick-logo custom-logo"><mat-icon>add</mat-icon></span>
                <span class="pick-name">Custom</span>
              </button>
            </div>

            <form class="form" (ngSubmit)="create()">
              <div class="field">
                <label for="sub-name">Service name</label>
                <input
                  id="sub-name"
                  name="name"
                  type="text"
                  autocomplete="off"
                  placeholder="Netflix"
                  [(ngModel)]="form.name"
                  (ngModelChange)="onNameChange($event)"
                  required
                />
              </div>

              <div class="field-row">
                <div class="field">
                  <label for="sub-amount">Amount (IDR)</label>
                  <input
                    id="sub-amount"
                    name="amount"
                    fdMoney
                    inputmode="numeric"
                    min="1"
                    placeholder="186.000"
                    [(ngModel)]="form.amount"
                    required
                  />
                </div>
                <div class="field">
                  <label for="sub-next">Next charge</label>
                  <input
                    id="sub-next"
                    name="next"
                    type="date"
                    [(ngModel)]="form.nextPaymentOn"
                    required
                  />
                </div>
              </div>

              <div class="field-row">
                <div class="field">
                  <label for="sub-frequency">Frequency</label>
                  <select id="sub-frequency" name="frequency" [(ngModel)]="form.frequency">
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="weekly">Weekly</option>
                    <option value="daily">Daily</option>
                  </select>
                </div>
                <div class="field">
                  <label for="sub-reminder">Remind (days)</label>
                  <input
                    id="sub-reminder"
                    name="reminder"
                    type="number"
                    min="0"
                    max="60"
                    [(ngModel)]="form.reminderDays"
                  />
                </div>
              </div>

              <div class="field">
                <label for="sub-account">Account</label>
                <select id="sub-account" name="account" [(ngModel)]="form.accountId">
                  <option value="">No account</option>
                  @for (account of accounts(); track account.id) {
                    <option [value]="account.id">{{ account.name }}</option>
                  }
                </select>
              </div>

              <div class="field">
                <label for="sub-category">Category</label>
                <select id="sub-category" name="category" [(ngModel)]="form.categoryId">
                  <option value="">No category</option>
                  @for (category of expenseCategories(); track category.id) {
                    <option [value]="category.id">{{ category.name }}</option>
                  }
                </select>
              </div>

              @if (error()) {
                <p class="form-error">{{ error() }}</p>
              }

              <button mat-flat-button type="submit" class="submit" [disabled]="busy()">
                <mat-icon>add</mat-icon>
                {{ busy() ? 'Adding…' : 'Add subscription' }}
              </button>
            </form>
          </mat-card>
        </aside>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .create-wrap {
        position: sticky;
        top: 16px;
      }
      .create-card {
        padding: 20px;
      }
      .create-card h2 {
        margin: 0;
        font-size: 1.3rem;
        font-weight: 600;
      }
      .create-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .create-head .eyebrow {
        margin-bottom: 2px;
      }
      .create-head .close {
        margin: -8px -8px 0 0;
      }
      .form-sub {
        margin: 6px 0 16px;
        font-size: 0.82rem;
        line-height: 1.45;
        color: var(--fd-ink-soft);
      }
      .picker {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
        margin-bottom: 18px;
      }
      .pick {
        display: grid;
        justify-items: center;
        gap: 4px;
        padding: 7px 3px 6px;
        border: 1px solid var(--fd-line);
        border-radius: 10px;
        background: transparent;
        color: var(--fd-ink-soft);
        font: inherit;
        cursor: pointer;
      }
      .pick:hover {
        border-color: var(--fd-line-strong);
        color: var(--fd-ink);
      }
      .pick.selected {
        border-color: var(--fd-ink);
        background: var(--fd-surface-2);
        color: var(--fd-ink);
      }
      .pick-logo {
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        // Brand marks stay on paper in both themes: several are drawn in black
        // and disappear on a dark tile.
        border: 1px solid var(--fd-line);
        border-radius: 8px;
        background: #f8f5ec;
      }
      .pick-logo img {
        width: 18px;
        height: 18px;
        object-fit: contain;
      }
      .custom-logo {
        color: #5f665c;
      }
      .custom-logo mat-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }
      .pick-name {
        max-width: 100%;
        font-size: 0.6rem;
        line-height: 1.1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .form {
        display: grid;
        gap: 11px;
      }
      .field {
        display: grid;
        gap: 5px;
      }
      .field label {
        font-size: 0.78rem;
        font-weight: 600;
        letter-spacing: 0;
        color: var(--fd-ink-soft);
      }
      .field input,
      .field select {
        width: 100%;
        box-sizing: border-box;
        padding: 9px 11px;
        border: 1px solid var(--fd-line-strong);
        border-radius: 9px;
        background: var(--fd-bg);
        color: var(--fd-ink);
        font-family: var(--fd-font-body);
        font-size: 0.9rem;
      }
      .field input:focus,
      .field select:focus {
        outline: 2px solid var(--mat-sys-primary);
        outline-offset: 1px;
        border-color: transparent;
      }
      .field-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .form-error {
        margin: 0;
        padding: 8px 10px;
        border-left: 2px solid var(--fd-brick);
        border-radius: 4px;
        background: color-mix(in srgb, var(--fd-brick) 8%, transparent);
        color: var(--fd-brick);
        font-size: 0.78rem;
      }
      .submit {
        width: 100%;
        height: 42px;
        margin-top: 4px;
      }
      @media (max-width: 1040px) {
        .layout {
          grid-template-columns: 1fr;
        }
        .create-wrap {
          position: static;
        }
      }
      @media (max-width: 640px) {
        .summary {
          flex-direction: column;
          align-items: flex-start;
          padding: 20px 18px;
          border-radius: 14px;
        }
        .total {
          font-size: clamp(1.8rem, 9vw, 2.3rem);
        }
        .next-charge {
          padding: 12px 0 0;
          border-top: 1px solid color-mix(in srgb, var(--fd-on-pine) 22%, transparent);
          border-left: 0;
          text-align: left;
        }
        .cards {
          grid-template-columns: 1fr;
        }
        .sub-card {
          padding: 14px 14px 6px;
        }
        .amount {
          font-size: 1.45rem;
          overflow-wrap: anywhere;
        }
        .facts {
          gap: 6px;
        }
        .facts span {
          font-size: 0.56rem;
        }
        .facts strong {
          font-size: 0.74rem;
        }
        .facts > div:nth-child(3) strong {
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sub-actions {
          padding: 6px 0 8px;
        }
        // 16px keeps iOS from zooming the page when a field is focused.
        .field input,
        .field select {
          font-size: 16px;
        }
        .pay {
          font-size: 0.82rem;
        }
        .sub-actions .mat-mdc-icon-button {
          width: 40px;
          height: 40px;
          min-width: 40px;
          min-height: 40px;
        }
        .reminder {
          padding: 12px 14px;
        }
        .reminder p {
          font-size: 0.8rem;
          line-height: 1.45;
        }
        .picker {
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 5px;
        }
        .pick {
          padding: 6px 2px 5px;
        }
        .pick-logo {
          width: 28px;
          height: 28px;
        }
        .pick-name {
          font-size: 0.56rem;
        }
        .field-row {
          grid-template-columns: 1fr;
          gap: 11px;
        }
        .create-card {
          padding: 18px 16px;
        }
        .empty {
          padding: 36px 16px;
        }
      }
    `,
  ],
})
export class Subscriptions implements OnDestroy {
  private readonly subscriptionsApi = inject(SubscriptionsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  readonly onboarding = inject(Onboarding);

  readonly featured = FEATURED_BRANDS;
  readonly subscriptions = signal<Subscription[]>([]);
  readonly selectedDay = signal('');
  readonly filtered = computed(() => this.subscriptions().filter(s =>
    !this.selectedDay() || (s.isActive && s.nextPaymentOn === this.selectedDay())));
  readonly formOpen = signal(false);
  readonly reminders = signal<SubscriptionReminder | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly selected = signal<string | null>(null);
  readonly busy = signal(false);
  readonly paying = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly error = signal<string | null>(null);

  readonly activeCount = computed(
    () => this.subscriptions().filter((sub) => sub.isActive).length,
  );
  readonly nextRenewal = computed(
    () =>
      this.subscriptions()
        .filter((sub) => sub.isActive)
        .sort((a, b) => a.nextPaymentOn.localeCompare(b.nextPaymentOn))[0] ?? null,
  );

  form = this.emptyForm();

  constructor() {
    this.accountsApi.list().subscribe((accounts) => this.accounts.set(accounts));
    this.categoriesApi.list().subscribe((categories) => this.categories.set(categories));
    this.load();
    this.actions.set({
      label: 'Add a subscription',
      icon: 'add',
      run: () => this.openForm(),
    });
  }

  ngOnDestroy(): void {
    this.actions.clear();
  }

  /** Closes the panel and clears what was half-typed in it. */
  closeForm(): void {
    this.formOpen.set(false);
    this.selected.set(null);
    this.form = this.emptyForm();
    this.error.set(null);
  }

  /**
   * On a phone the panel renders below the card list, so opening it at the top
   * of the page put the form ~1500px below the fold with no sign it existed.
   * Bring it into view and put the cursor in the first field.
   */
  openForm(): void {
    this.selectedDay.set('');
    this.formOpen.set(true);
    setTimeout(() => {
      const panel = document.getElementById('new-subscription');
      panel?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      const name = document.getElementById('sub-name') as HTMLInputElement | null;
      name?.focus({ preventScroll: true });
    }, 80);
  }

  brand(name: string): ServiceBrand | null {
    return serviceBrand(name);
  }

  brandColor(name: string): string {
    return serviceBrand(name)?.color ?? 'var(--fd-ink-soft)';
  }

  initials(name: string): string {
    return brandInitials(name);
  }

  kind(name: string): string {
    return serviceBrand(name)?.kind ?? 'Subscription';
  }

  expenseCategories(): Category[] {
    return this.categories().filter((category) => category.type === 'expense');
  }

  monthlyTotal(): number {
    return this.subscriptions()
      .filter((sub) => sub.isActive)
      .reduce((sum, sub) => sum + Number(sub.monthlyEquivalentMinor), 0);
  }

  daysLabel(sub: Subscription): string {
    if (sub.daysUntil === 0) {
      return 'today';
    }
    if (sub.daysUntil === 1) {
      return 'tomorrow';
    }
    if (sub.daysUntil === -1) {
      return 'yesterday';
    }
    return sub.daysUntil > 0 ? `in ${sub.daysUntil} days` : `${-sub.daysUntil} days ago`;
  }

  frequencyLabel(sub: Subscription): string {
    const unit = { monthly: 'mo', yearly: 'yr', weekly: 'wk', daily: 'day' }[
      sub.frequency
    ] ?? sub.frequency;
    return sub.interval > 1 ? `/ ${sub.interval} ${unit}` : `/ ${unit}`;
  }

  pick(brand: ServiceBrand): void {
    this.selected.set(brand.key);
    this.form.name = brand.name;
    this.error.set(null);
    const wanted = KIND_CATEGORIES[brand.kind];
    const match = this.expenseCategories().find((category) =>
      wanted.some((word) => category.name.toLowerCase().includes(word)),
    );
    if (match) {
      this.form.categoryId = match.id;
    }
  }

  pickCustom(): void {
    this.selected.set('custom');
    this.form.name = '';
    this.error.set(null);
  }

  onNameChange(name: string): void {
    this.selected.set(serviceBrand(name)?.key ?? 'custom');
  }

  load(): void {
    this.loading.set(this.subscriptions().length === 0);
    this.loadError.set(false);
    this.subscriptionsApi.list().subscribe({
      next: (items) => {
        this.loading.set(false);
        this.subscriptions.set(items);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
    this.subscriptionsApi.reminders(7).subscribe({
      next: (reminders) => this.reminders.set(reminders),
      error: () => this.reminders.set(null),
    });
  }

  create(): void {
    const amount = Math.round(Number(this.form.amount) || 0);
    if (!this.form.name.trim() || amount <= 0) {
      this.error.set('Add a service name and an amount above zero.');
      return;
    }
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.subscriptionsApi
      .create({
        name: this.form.name.trim(),
        amountMinor: amount,
        accountId: this.form.accountId || undefined,
        categoryId: this.form.categoryId || undefined,
        frequency: this.form.frequency,
        nextPaymentOn: this.form.nextPaymentOn,
        reminderDays: Number(this.form.reminderDays) || 0,
      })
      .subscribe({
      next: () => {
        this.busy.set(false);
        this.selected.set(null);
        this.form = this.emptyForm();
        this.formOpen.set(false);
        this.load();
      },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not save the subscription.');
        },
      });
  }

  pay(sub: Subscription): void {
    this.paying.set(sub.id);
    this.subscriptionsApi.pay(sub.id).subscribe({
      next: (res) => {
        this.paying.set(null);
        // Paying is recorded on the server and cannot be undone from here, so
        // the message says what changed rather than offering a button that
        // would lie. The server only writes an expense when the subscription
        // has an account and a category; otherwise it just advances the date.
        this.feedback.notice(
          res.transactionId
            ? `${sub.name} paid and recorded as an expense`
            : `${sub.name} marked paid. Add an account and a category to have the expense recorded too.`,
        );
        this.load();
      },
      error: () => {
        this.paying.set(null);
        this.error.set('Could not record the payment.');
      },
    });
  }

  remove(sub: Subscription): void {
    const index = this.subscriptions().indexOf(sub);
    this.subscriptions.set(this.subscriptions().filter((row) => row.id !== sub.id));
    if (!this.filtered().length) this.selectedDay.set('');
    this.feedback.offer(
      `Deleted the ${sub.name} subscription`,
      () => this.subscriptionsApi.remove(sub.id),
      () => {
        const rows = [...this.subscriptions()];
        rows.splice(Math.max(0, index), 0, sub);
        this.subscriptions.set(rows);
      },
      () => this.load(),
    );
  }

  private emptyForm() {
    return {
      name: '',
      amount: null as number | null,
      accountId: '',
      categoryId: '',
      frequency: 'monthly' as Frequency,
      nextPaymentOn: new Date().toISOString().slice(0, 10),
      reminderDays: 3,
    };
  }
}
