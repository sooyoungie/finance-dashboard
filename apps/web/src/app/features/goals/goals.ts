import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { AccountsApi } from '../../core/api/accounts.api';
import { Account, Goal } from '../../core/api/api.models';
import { GoalsApi } from '../../core/api/goals.api';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { MoneyInput } from '../../shared/money-input'
import { PageState } from '../../shared/page-state';
import { Feedback } from '../../shared/feedback.service';
import { PageActions } from '../../core/page-actions';
import { Onboarding } from '../../core/onboarding';
import { FirstHint } from '../../shared/first-hint';

@Component({
  selector: 'app-goals',
  imports: [
    DatePipe,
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
      @if (!onboarding.hasHint('goals')) {
        <fd-first-hint (ack)="onboarding.markHint('goals')">
          A goal is a saving target with a date. The app works out what to put aside each month.
        </fd-first-hint>
      }
      @if (formOpen()) {
      <mat-card>
        <mat-card-header>
          <mat-card-title>New goal</mat-card-title>
          <mat-card-subtitle>Link an account to track progress automatically</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <form class="row" (ngSubmit)="create()">
            <mat-form-field appearance="outline">
              <mat-label>Name</mat-label>
              <input matInput name="name" [(ngModel)]="form.name" required />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Target (IDR)</mat-label>
              <input matInput name="target" fdMoney inputmode="numeric" min="1" [(ngModel)]="form.target" required />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Target date</mat-label>
              <input matInput name="targetDate" type="date" [(ngModel)]="form.targetDate" />
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Linked account</mat-label>
              <mat-select name="account" [(ngModel)]="form.linkedAccountId">
                <mat-option value="">None</mat-option>
                @for (account of accounts(); track account.id) {
                  <mat-option [value]="account.id">{{ account.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <div class="form-actions">
              <button mat-stroked-button type="button" class="cancel" [disabled]="busy()" (click)="formOpen.set(false)">
                Cancel
              </button>
              <button mat-flat-button type="submit" [disabled]="busy()">
                <mat-icon>add</mat-icon>
                Add goal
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
          <mat-card-title>Your goals</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          @if (viewState(); as state) {
            <fd-page-state
              [kind]="state"
              [title]="state === 'error' ? 'Could not load your goals' : 'Loading your goals'"
              [message]="state === 'error'
                ? 'The server did not answer. Nothing has been lost.'
                : 'Checking progress against each target.'"
              [rows]="'76,90,64'"
              (retry)="load()"
            />
          } @else {
          @for (goal of goals(); track goal.id) {
            <div class="goal">
              <div class="head">
                <strong>{{ goal.name }}</strong>
                @if (goal.achieved) {
                  <span class="badge done">achieved</span>
                } @else if (goal.targetDate) {
                  <span class="badge">{{ daysLabel(goal) }}</span>
                }
                <span class="spacer"></span>
                <span class="numbers">
                  {{ goal.savedMinor | currencyMinor }} / {{ goal.targetMinor | currencyMinor }}
                </span>
                <button mat-icon-button aria-label="Delete goal" (click)="remove(goal)">
                  <mat-icon>delete_outline</mat-icon>
                </button>
              </div>
              <mat-progress-bar
                mode="determinate"
                [value]="clamp(goal.percentSaved)"
                [class.done]="goal.achieved"
              />
              <span class="meta">
                {{ goal.percentSaved }}% saved
                @if (goal.linkedAccountName) {
                  · tracked from {{ goal.linkedAccountName }}
                }
                @if (hasRemaining(goal)) {
                  · {{ goal.remainingMinor | currencyMinor }} to go
                }
                @if (goal.monthlyNeededMinor !== null && !goal.achieved) {
                  · save {{ goal.monthlyNeededMinor | currencyMinor }}/month
                }
                @if (goal.targetDate) {
                  · by {{ goal.targetDate | date: 'mediumDate' }}
                }
              </span>
            </div>
          } @empty {
            <p class="muted">No goals yet. Add one above.</p>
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
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: flex-start;
      }
      .row mat-form-field {
        flex: 1 1 160px;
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
      .goal {
        padding: 0.75rem 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      .goal:last-child {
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
      .numbers {
        font-variant-numeric: tabular-nums;
        color: var(--mat-sys-on-surface-variant);
      }
      .badge {
        font-size: 0.72rem;
        border-radius: 999px;
        padding: 0.1rem 0.55rem;
        background: var(--mat-sys-surface-container-high);
        color: var(--mat-sys-on-surface-variant);
      }
      .badge.done {
        background: var(--mat-sys-tertiary-container);
        color: var(--mat-sys-on-tertiary-container);
      }
      mat-progress-bar.done {
        --mat-progress-bar-active-indicator-color: var(--mat-sys-tertiary);
      }
      .meta {
        display: block;
        margin-top: 0.35rem;
        font-size: 0.8rem;
        color: var(--mat-sys-on-surface-variant);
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
        .goal {
          padding: 0.85rem 0;
        }
        .head {
          flex-wrap: wrap;
          gap: 0.4rem 0.5rem;
        }
        .head strong {
          font-size: 0.95rem;
        }
        .badge {
          font-size: 0.64rem;
          padding: 0.12rem 0.5rem;
        }
        .numbers {
          flex-basis: 100%;
          order: 4;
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
          line-height: 1.5;
          overflow-wrap: anywhere;
        }
      }
    `,
  ],
})
export class Goals implements OnDestroy {
  private readonly goalsApi = inject(GoalsApi);
  private readonly accountsApi = inject(AccountsApi);
  private readonly feedback = inject(Feedback);
  private readonly actions = inject(PageActions);
  readonly onboarding = inject(Onboarding);

  readonly goals = signal<Goal[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly formOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);

  form = {
    name: '',
    target: null as number | null,
    targetDate: '',
    linkedAccountId: '',
  };

  constructor() {
    this.accountsApi.list().subscribe((accounts) => this.accounts.set(accounts));
    this.load();
    this.actions.set({
      label: 'Add a goal',
      icon: 'add',
      run: () => this.formOpen.set(true),
    });
  }

  ngOnDestroy(): void {
    this.actions.clear();
  }

  load(): void {
    this.loading.set(this.goals().length === 0);
    this.loadError.set(false);
    this.goalsApi.list().subscribe({
      next: (goals) => {
        this.loading.set(false);
        this.goals.set(goals);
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

  daysLabel(goal: Goal): string {
    const days = goal.daysLeft ?? 0;
    return days >= 0 ? `${days} days left` : 'past due';
  }

  hasRemaining(goal: Goal): boolean {
    return Number(goal.remainingMinor) > 0;
  }

  create(): void {
    const target = Math.round(Number(this.form.target) || 0);
    if (!this.form.name.trim() || target <= 0 || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.goalsApi
      .create({
        name: this.form.name.trim(),
        targetMinor: target,
        targetDate: this.form.targetDate || undefined,
        linkedAccountId: this.form.linkedAccountId || undefined,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.form = { name: '', target: null, targetDate: '', linkedAccountId: '' };
          this.formOpen.set(false);
          this.load();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not save the goal.');
        },
      });
  }

  remove(goal: Goal): void {
    const index = this.goals().indexOf(goal);
    this.goals.set(this.goals().filter((row) => row.id !== goal.id));
    this.feedback.offer(
      `Deleted the goal "${goal.name}"`,
      () => this.goalsApi.remove(goal.id),
      () => {
        const rows = [...this.goals()];
        rows.splice(Math.max(0, index), 0, goal);
        this.goals.set(rows);
      },
      () => this.load(),
    );
  }
}
