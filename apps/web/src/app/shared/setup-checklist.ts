import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { Onboarding } from '../core/onboarding';

interface Step {
  key: 'account' | 'transaction' | 'budget';
  title: string;
  detail: string;
  done: boolean;
  link: string;
  linkLabel: string;
  unknown: boolean;
}

/**
 * The "Set up your ledger" card on Overview. Completion comes from the data
 * the app already loaded, never from storage, so a step cannot stay unchecked
 * after the work is done or claim done before the request answered.
 */
@Component({
  selector: 'fd-setup-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LowerCasePipe, MatButtonModule, MatIconModule, MatCardModule, RouterLink],
  template: `
    <mat-card class="setup-card">
      <mat-card-content>
        <div class="check-head">
          <h2>Set up your ledger</h2>
          <span class="prog" aria-live="polite">{{ paused() ? 'Checking progress' : doneCount() + ' of 3' }}</span>
        </div>
        <div
          class="bar"
          role="progressbar"
          [attr.aria-valuenow]="paused() ? null : doneCount()" aria-label="Setup progress"
          [attr.aria-valuemin]="0"
          [attr.aria-valuemax]="steps().length"
        >
          <i [style.width.%]="(doneCount() / steps().length) * 100"></i>
        </div>
        <ul class="steps">
          @for (step of steps(); track step.key) {
            <li [class.done]="step.done">
              <span class="box" aria-hidden="true">{{ step.done ? '&#10003;' : '' }}</span>
              <span class="copy">
                <span class="t">{{ step.title }}</span>
                <span class="d">{{ step.detail }}</span>
              </span>
              @if (!step.done && !step.unknown && (step.key === 'account' || accounts().length)) {
                <a class="go" [routerLink]="step.link" [attr.aria-label]="step.title"
                   [queryParams]="step.key === 'budget' ? null : { add: 1 }">{{ step.linkLabel }}</a>
              }
            </li>
          }
        </ul>
        @if (paused()) {
          <p class="next-line">Progress will update when your data is available.</p>
        } @else if (next(); as next) {
          <p class="next-line">
            Next: <b>{{ next.title | lowercase }}</b> {{ nextTail(next.key) }}
          </p>
        } @else {
          <p class="next-line">All set. The card will hide itself.</p>
        }
        <button mat-button type="button" class="hide" (click)="dismiss.emit()">Hide</button>
      </mat-card-content>
    </mat-card>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .check-head {
        display: flex;
        align-items: baseline;
        gap: 10px;
      }
      h2 {
        margin: 0;
        font-family: var(--fd-font-display);
        font-size: 1.06rem;
        font-weight: 600;
      }
      .prog {
        margin-left: auto;
        font-size: 0.78rem;
        color: var(--fd-ink-soft);
        font-variant-numeric: tabular-nums;
      }
      .bar {
        height: 5px;
        border-radius: 999px;
        background: var(--fd-surface-2);
        margin: 10px 0 4px;
        overflow: hidden;
      }
      .bar i {
        display: block;
        height: 100%;
        background: var(--fd-marigold);
        border-radius: 999px;
        transition: width 0.25s ease;
      }
      .steps {
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
      }
      .steps li {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 0;
        border-top: 1px solid var(--fd-line);
      }
      .steps li:first-child {
        border-top: 0;
      }
      .box {
        width: 22px;
        height: 22px;
        flex: none;
        border-radius: 7px;
        display: grid;
        place-items: center;
        border: 1.5px solid var(--fd-line-strong);
        color: transparent;
        font-size: 0.8rem;
        font-weight: 700;
      }
      .steps li.done .box {
        background: var(--fd-good);
        border-color: var(--fd-good);
        color: #fff;
      }
      .copy {
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .t {
        font-weight: 600;
        font-size: 0.92rem;
      }
      .d {
        color: var(--fd-ink-soft);
        font-size: 0.82rem;
        margin-top: 1px;
      }
      .go {
        margin-left: auto;
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--fd-pine);
        white-space: nowrap;
      }
      :host-context(.dark) .go {
        color: var(--fd-marigold);
      }
      .steps li.done .t,
      .steps li.done .d {
        color: var(--fd-ink-soft);
      }
      .next-line {
        margin: 10px 0 0;
        font-size: 0.86rem;
        color: var(--fd-ink-soft);
      }
      .next-line b {
        color: var(--fd-ink);
      }
      .hide {
        margin-top: 6px;
        padding: 0;
        font-size: 0.8rem;
        color: var(--fd-ink-soft);
        min-width: 0;
      }
      @media (max-width: 640px) {
        .steps li {
          gap: 8px;
        }
        .check-head { flex-wrap: wrap; }
        .go { display: grid; place-items: center; min-width: 44px; min-height: 44px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .bar i {
          transition: none;
        }
      }
    `,
  ],
})
export class SetupChecklist {
  readonly onboarding = inject(Onboarding);

  /** Data the dashboard already loaded; a null means "not answered yet". */
  readonly accounts = input.required<unknown[]>();
  readonly transactions = input.required<unknown[]>();
  readonly budgets = input.required<unknown[]>();
  readonly goals = input.required<unknown[]>();
  readonly accountUnknown = input(false);
  readonly activityUnknown = input(false);
  readonly planUnknown = input(false);
  readonly subscriptionUnknown = input(false);
  readonly subscriptions = input<unknown[]>([]);
  readonly paused = computed(() => this.steps().some(step => step.unknown));
  readonly dismiss = output<void>();

  readonly doneCount = computed(
    () => this.steps().filter((s) => s.done).length,
  );

  readonly next = computed(() => this.steps().find((s) => !s.done) ?? null);

  readonly steps = computed<Step[]>(() => {
    const accounts = this.accounts();
    const transactions = this.transactions();
    const budgetsOrGoals = [...this.budgets(), ...this.goals()];
    const goal = this.onboarding.state().goal;
    const bills = goal === 'bills';
    const planned = bills ? this.subscriptions().length > 0 : budgetsOrGoals.length > 0;
    const planUnknown = bills ? this.subscriptionUnknown() : !planned && this.planUnknown();
    const steps: Step[] = [
      {
        key: 'account',
        title: this.accountUnknown() ? 'Account status unavailable' : 'Add an account',
        detail: this.accountUnknown() ? 'Your accounts haven’t loaded yet.' : 'BCA, Cash, GoPay, or anything you use',
        done: !this.accountUnknown() && accounts.length > 0,
        unknown: this.accountUnknown(),
        link: '/accounts',
        linkLabel: 'Add',
      },
      {
        key: 'transaction',
        title: 'Record a transaction',
        detail: 'Money in, out, or between your accounts',
        done: !this.activityUnknown() && transactions.length > 0,
        unknown: this.activityUnknown(),
        link: '/transactions',
        linkLabel: 'Add',
      },
      {
        key: 'budget',
        title: goal === 'bills' ? 'Add a subscription' : 'Set one budget or goal',
        detail:
          goal === 'bills'
            ? 'A recurring charge you want to watch'
            : 'A monthly limit, or a saving target',
        done: !planUnknown && planned,
        unknown: planUnknown,
        link: bills ? '/subscriptions' : goal === 'save' ? '/goals' : '/budgets',
        linkLabel: goal === 'bills' ? 'Add' : 'Set',
      },
    ];
    // The goal only reorders. An account always comes first: no transaction
    // or budget can work without one. A bills goal points at subscriptions
    // after the account, because that is where renewals are managed.
    const lead =
      goal === 'save' || goal === 'bills'
        ? accounts.length > 0
          ? 'budget'
          : 'account'
        : accounts.length > 0
          ? 'transaction'
          : 'account';
    return steps.sort((a, b) => {
      if (a.done !== b.done) {
        return a.done ? 1 : -1;
      }
      if (a.key === lead) {
        return -1;
      }
      if (b.key === lead) {
        return 1;
      }
      return 0;
    });
  });

  constructor() {
    // The spec's end state: when every step is done the card removes itself,
    // without asking the user to find the Hide button. The `requested` guard
    // keeps the effect from re-firing while the parent removes the card.
    effect(() => {
      if (this.requested || this.paused()) {
        return;
      }
      if (this.doneCount() === this.steps().length) {
        this.requested = true;
        // Record the dismissal here as well as emitting: the card must stay
        // hidden on the next visit even if no parent is listening.
        this.onboarding.dismiss();
        this.dismiss.emit();
      }
    });
  }

  private requested = false;

  nextTail(key: Step['key']): string {
    switch (key) {
      case 'account':
        return 'so your money has a home.';
      case 'transaction':
        return 'so Overview starts telling your story.';
      case 'budget':
        return this.onboarding.state().goal === 'bills'
          ? 'so renewals show up on Overview before they hit.'
          : this.onboarding.state().goal === 'save' ? 'to start tracking a savings target.' : 'so the app can warn you before a limit is reached.';
    }
  }
}
