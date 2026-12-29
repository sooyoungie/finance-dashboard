import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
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
  imports: [RouterLink],
  template: `
    <section aria-label="Set up your ledger">
      <header>
        <strong aria-live="polite"
          >Setup · {{ paused() ? 'Checking progress' : doneCount() + ' of 3' }}</strong
        >
        <button type="button" (click)="dismiss.emit()">Hide</button>
      </header>
      <div
        class="track"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin="0"
        aria-valuemax="3"
        [attr.aria-valuenow]="paused() ? null : doneCount()"
      >
        @for (step of steps(); track step.key) {
          <i [class.filled]="$index < doneCount()"></i>
        }
      </div>
      @if (!accounts().length || paused()) {
        <ul>
          @for (step of steps(); track step.key) {
            <li [class.done]="step.done" [class.active]="step === next() && !step.unknown">
              <span class="check">{{ step.done ? '✓' : step.unknown ? '?' : '' }}</span>
              <span class="t">{{ step.title }}</span>
            </li>
          }
        </ul>
      }
      @if (next(); as step) {
        @if (accounts().length && !accountUnknown() && !step.unknown) {
          <h2>{{ step.title }}</h2>
          <p>{{ step.detail }}</p>
          <a
            class="go"
            [routerLink]="step.link"
            [queryParams]="step.key === 'transaction' ? { add: 1 } : null"
            >{{ step.linkLabel }}</a
          >
          @if (step.link === '/budgets' || step.link === '/goals') {
            <a class="alt" [routerLink]="step.link === '/budgets' ? '/goals' : '/budgets'">
              {{ step.link === '/budgets' ? 'View goals' : 'View budgets' }}
            </a>
          }
        }
      } @else {
        <strong>All set</strong>
      }
    </section>
  `,
  styles: `
    section {
      overflow-wrap: anywhere;
      padding: 18px;
      background: var(--fd-surface);
      border: 1px solid var(--fd-line);
      border-radius: 20px;
      font-size: 14px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: -12px 0 -2px;
    }
    button {
      font: 600 13px var(--fd-font-body);
      color: var(--mat-sys-primary);
      border: 0;
      background: none;
      cursor: pointer;
      min-width: 44px;
      min-height: 44px;
      text-align: right;
      padding: 0;
    }
    .track {
      display: flex;
      gap: 5px;
      margin: 0 0 12px;
    }
    i {
      flex: 1;
      height: 5px;
      border-radius: 5px;
      background: var(--fd-line);
    }
    .filled {
      background: #efb94f;
    }
    ul {
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    li {
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: 20px;
    }
    .check {
      display: grid;
      place-items: center;
      width: 18px;
      height: 18px;
      border: 1px solid currentColor;
      border-radius: 50%;
      flex: none;
    }
    .active {
      font-weight: 600;
    }
    .active .check {
      background: var(--fd-good);
      border: 2px solid var(--fd-good);
      box-shadow: inset 0 0 0 3px var(--fd-surface);
    }
    h2 {
      font: 650 22px/1.2 var(--fd-font-display);
      letter-spacing: -0.035em;
      margin: 0;
    }
    p {
      margin: 6px 0 13px;
      line-height: 1.45;
      color: var(--fd-ink-soft);
    }
    a {
      display: grid;
      place-items: center;
      min-height: 46px;
      font-weight: 650;
      text-decoration: none;
      border-radius: 32px;
    }
    a:hover,
    button:hover {
      text-decoration: underline;
    }
    .go {
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
    }
    .alt {
      margin: 1px 0 -12px;
    }
  `,
})
export class SetupChecklist {
  readonly onboarding = inject(Onboarding);

  /** Data the dashboard already loaded; a null means "not answered yet". */
  readonly firstCategory = input<string | null>();
  readonly accounts = input.required<unknown[]>();
  readonly transactions = input.required<unknown[]>();
  readonly budgets = input.required<unknown[]>();
  readonly goals = input.required<unknown[]>();
  readonly accountUnknown = input(false);
  readonly activityUnknown = input(false);
  readonly planUnknown = input(false);
  readonly subscriptionUnknown = input(false);
  readonly subscriptions = input<unknown[]>([]);
  readonly paused = computed(() => this.steps().some((step) => step.unknown));
  readonly dismiss = output<void>();

  readonly doneCount = computed(() => this.steps().filter((s) => s.done).length);

  readonly next = computed(() => this.steps().find((s) => !s.done) ?? null);

  readonly steps = computed<Step[]>(() => {
    const accounts = this.accounts();
    const transactions = this.transactions();
    const budgetsOrGoals = [...this.budgets(), ...this.goals()];
    const goal = this.onboarding.state().goal;
    const bills = goal === 'bills';
    const saving = goal === 'save';
    const planned = bills ? this.subscriptions().length > 0 : budgetsOrGoals.length > 0;
    const planUnknown = bills ? this.subscriptionUnknown() : !planned && this.planUnknown();
    const steps: Step[] = [
      {
        key: 'account',
        title: this.accountUnknown() ? 'Account status unavailable' : 'Add an account',
        detail: this.accountUnknown()
          ? 'Your accounts haven’t loaded yet.'
          : 'BCA, Cash, GoPay, or anything you use',
        done: !this.accountUnknown() && accounts.length > 0,
        unknown: this.accountUnknown(),
        link: '/accounts',
        linkLabel: 'Add',
      },
      {
        key: 'transaction',
        title: 'Record a transaction',
        detail: 'Enter a purchase or income to see your balance change.',
        done: !this.activityUnknown() && transactions.length > 0,
        unknown: this.activityUnknown(),
        link: '/transactions',
        linkLabel: 'Add transaction',
      },
      {
        key: 'budget',
        title: bills
          ? 'Add a subscription'
          : saving
            ? 'Choose a savings goal'
            : 'Set a budget or goal',
        detail: bills
          ? 'Track your next renewal and see upcoming charges.'
          : saving
            ? 'Set a target and a date, then follow your progress.'
            : this.firstCategory()
              ? 'Set a limit for ' + this.firstCategory() + ' or start saving toward a goal.'
              : 'Choose a monthly spending limit or a savings target.',
        done: !planUnknown && planned,
        unknown: planUnknown,
        link: bills ? '/subscriptions' : goal === 'save' ? '/goals' : '/budgets',
        linkLabel: bills ? 'View subscriptions' : saving ? 'View goals' : 'Set a budget',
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
}
