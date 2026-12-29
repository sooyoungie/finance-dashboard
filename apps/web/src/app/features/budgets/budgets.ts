import { Spending, localMonth } from '../../shared/spending';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Budget, Category } from '../../core/api/api.models';
import { BudgetsApi } from '../../core/api/budgets.api';
import { CategoriesApi } from '../../core/api/categories.api';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';

@Component({
  selector: 'app-budgets',
  imports: [
    Spending,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    CurrencyMinorPipe,
    MoneyInput,
    PageState,
    FirstHint,
  ],
  template: `
    <div class="page">
      @if (!onboarding.hasHint('budgets')) {
        <fd-first-hint (ack)="onboarding.markHint('budgets')">
          A budget is a monthly limit for one category. It warns you before the limit is reached.
        </fd-first-hint>
      }
      <div class="budget-grid">
      <div class="page">
      <mat-card>
        <mat-card-header>
          <mat-card-title>Monthly budgets</mat-card-title>
          <mat-card-subtitle>Set a spending limit per category</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <div class="toolbar">
            <mat-form-field appearance="outline">
              <mat-label>Month</mat-label>
              <input matInput type="month" [ngModel]="month()" (ngModelChange)="setMonth($event)" />
            </mat-form-field>
          </div>

          @if (formOpen()) {
          <form class="row" (ngSubmit)="create()" id="budget-form">
            <mat-form-field appearance="outline">
              <mat-label>Category</mat-label>
              <mat-select [(ngModel)]="form.categoryId" name="category" required>
                @for (category of expenseCategories(); track category.id) {
                  <mat-option [value]="category.id">{{ category.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Limit (IDR)</mat-label>
              <input
                matInput
                name="limit"
                fdMoney
                inputmode="numeric"
                min="1"
                [(ngModel)]="form.limit"
                required
              />
            </mat-form-field>
            <div class="form-actions">
              <button mat-stroked-button type="button" class="cancel" [disabled]="busy()" (click)="formOpen.set(false)">
                Cancel
              </button>
              <button mat-flat-button type="submit" [disabled]="busy()">
                <mat-icon>add</mat-icon>
                Set budget
              </button>
            </div>
          </form>
          @if (error()) {
            <p class="error">{{ error() }}</p>
          }
          }
        </mat-card-content>
      </mat-card>

      <mat-card>
        <mat-card-content>
          @if (viewState(); as state) {
            <fd-page-state
              [kind]="state"
              [title]="state === 'error' ? 'Could not load your budgets' : 'Loading your budgets'"
              [message]="state === 'error'
                ? 'The server did not answer. Your limits are unchanged.'
                : 'Adding up what each category has used this month.'"
              [rows]="'88,72,80'"
              (retry)="load()"
            />
          } @else {
          @for (budget of budgets(); track budget.id) {
            <div class="budget">
              <div class="head">
                <span class="dot" [style.background]="budget.categoryColor || '#90a4ae'"></span>
                <strong>{{ budget.categoryName }}</strong>
                <span class="spacer"></span>
                <span class="numbers">
                  {{ budget.spentMinor | currencyMinor }} /
                  {{ budget.limitMinor | currencyMinor }}
                </span>
                <button mat-icon-button aria-label="Delete budget" (click)="remove(budget)">
                  <mat-icon>delete_outline</mat-icon>
                </button>
              </div>
              <mat-progress-bar
                [mode]="'determinate'"
                [value]="clamp(budget.percentUsed)"
                [class.over]="budget.overLimit"
              />
              <span class="meta" [class.over-text]="budget.overLimit">
                @if (budget.overLimit) {
                  Over by {{ -budget.remainingMinor | currencyMinor }} ({{ budget.percentUsed }}%)
                } @else {
                  {{ budget.remainingMinor | currencyMinor }} left ({{ budget.percentUsed }}% used)
                }
              </span>
            </div>
          } @empty {
            <p class="muted">No budgets for {{ month() }}. Add one above.</p>
          }
          }
        </mat-card-content>
      </mat-card>
      </div>
      <app-spending [month]="month()" />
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
      .budget-grid {display:grid;gap:20px;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);align-items:start}
      .head {flex-wrap:wrap;overflow-wrap:anywhere}
      @media(max-width:1120px) {.budget-grid {grid-template-columns:100%;gap:14px}}
      .toolbar {
        margin-bottom: 0.5rem;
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
      .budget {
        padding: 0.75rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .budget:last-child {
        border-bottom: 0;
      }
      .head {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        margin-bottom: 0.5rem;
      }
      .spacer {
        flex: 1;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
      }
      .numbers {
        font-variant-numeric: tabular-nums;
        color: var(--mat-sys-on-surface-variant);
      }
      .meta {
        display: block;
        margin-top: 0.35rem;
        font-size: 0.8rem;
        color: var(--mat-sys-on-surface-variant);
      }
      .over-text {
        color: var(--mat-sys-error);
      }
      mat-progress-bar.over {
        --mat-progress-bar-active-indicator-color: var(--mat-sys-error);
        --mat-progress-bar-track-color: var(--mat-sys-error-container);
      }
      .muted {
        color: var(--mat-sys-on-surface-variant);
      }
      .error {
        color: var(--mat-sys-error);
        margin: 0.5rem 0 0;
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
        .budget {
          padding: 0.85rem 0;
        }
        .head {
          flex-wrap: wrap;
          gap: 0.4rem 0.5rem;
        }
        .head strong {
          font-size: 0.95rem;
        }
        .numbers {
          flex-basis: 100%;
          order: 3;
          font-family: var(--fd-font-display);
          font-size: 1.02rem;
          color: var(--mat-sys-on-surface);
          overflow-wrap: anywhere;
        }
        .head .mat-mdc-icon-button {
          width: 36px;
          height: 36px;
          min-width: 36px;
          min-height: 36px;
          margin-right: -6px;
        }
        .meta {
          line-height: 1.45;
        }
      }
    `,
  ],
})
export class Budgets implements OnDestroy {
  private readonly budgetsApi = inject(BudgetsApi);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  readonly onboarding = inject(Onboarding);

  readonly budgets = signal<Budget[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly month = signal(localMonth());
  readonly formOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);

  form = { categoryId: '', limit: null as number | null };

  expenseCategories(): Category[] {
    return this.categories().filter((c) => c.type === 'expense');
  }

  constructor() {
    this.categoriesApi.list('expense').subscribe((categories) => {
      this.categories.set(categories);
      this.form.categoryId = categories[0]?.id ?? '';
    });
    this.load();
    this.actions.set({
      label: 'Set a budget',
      icon: 'add',
      run: () => this.openForm(),
    });
  }

  /**
   * Opens the limit form from the page head and brings it into view. The card
   * holding it sits above the list, so on a phone the head button would
   * otherwise look like it did nothing.
   */
  openForm(): void {
    this.formOpen.set(true);
    setTimeout(() => {
      const form = document.getElementById('budget-form');
      form?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      const category = form?.querySelector('mat-select');
      (category as HTMLElement | null)?.focus({ preventScroll: true });
    }, 80);
  }

  ngOnDestroy(): void {
    // The head action belongs to this page, not to the shell.
    this.actions.clear();
  }

  setMonth(month: string): void {
    if (month) {
      this.month.set(month);
      this.load();
    }
  }

  load(): void {
    this.loading.set(this.budgets().length === 0);
    this.loadError.set(false);
    this.budgetsApi.list(this.month()).subscribe({
      next: (budgets) => {
        this.loading.set(false);
        this.budgets.set(budgets);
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

  clamp(value: number): number {
    return Math.max(0, Math.min(100, value));
  }

  create(): void {
    const limit = Math.round(Number(this.form.limit) || 0);
    if (!this.form.categoryId || limit <= 0 || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.budgetsApi
      .create({ categoryId: this.form.categoryId, month: this.month(), limitMinor: limit })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.form.limit = null;
          // The form folds away once the limit is saved; the page goes back to
          // showing what each category has used this month.
          this.formOpen.set(false);
          this.load();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not save the budget.');
        },
      });
  }

  remove(budget: Budget): void {
    const index = this.budgets().indexOf(budget);
    this.budgets.set(this.budgets().filter((row) => row.id !== budget.id));
    this.feedback.offer(
      `Removed the ${budget.categoryName} budget`,
      () => this.budgetsApi.remove(budget.id),
      () => {
        const rows = [...this.budgets()];
        rows.splice(Math.max(0, index), 0, budget);
        this.budgets.set(rows);
      },
      () => this.load(),
    );
  }
}
