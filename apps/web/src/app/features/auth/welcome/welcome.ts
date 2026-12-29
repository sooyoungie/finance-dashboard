import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { Onboarding, OnboardingGoal } from '../../../core/onboarding';
import { Analytics } from '../../../core/analytics';

interface GoalOption {
  key: OnboardingGoal;
  label: string;
  detail: string;
}

const GOALS: GoalOption[] = [
  {
    key: 'spend',
    label: 'Track where my money goes',
    detail: 'See spending by category and month',
  },
  {
    key: 'save',
    label: 'Save for something',
    detail: 'Set a target and watch it fill',
  },
  {
    key: 'bills',
    label: 'Keep up with bills and renewals',
    detail: 'See what comes out and when',
  },
];

/**
 * The one-screen welcome after sign-up, per the approved onboarding spec.
 * It only sets a goal: the choice decides which checklist step is highlighted
 * first, nothing else. The panel is pine in both themes; the page is outside
 * the auth guard, so a signed-in user can still see it exactly once.
 */
@Component({
  selector: 'app-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="welcome">
      <header class="welcome-top">
        <img
          class="wordmark"
          src="brand/logo-reverse.svg"
          alt="Fincodi. A calmer ledger."
          width="216"
          height="58"
        />
        <button type="button" class="skip" (click)="finish()">Skip for now</button>
      </header>

      <main class="welcome-body" id="main" tabindex="-1">
        <h1>What would you like to do first?</h1>
        <p class="sub">
          Pick one so Fincodi can point you to the right first step. You can
          change it later.
        </p>
        <div class="goals">
          @for (g of goals; track g.key) {
            <button
              type="button"
              class="goal"
              [attr.aria-pressed]="selected() === g.key"
              (click)="select(g.key)"
            >
              <span class="g-icon" aria-hidden="true">
                @switch (g.key) {
                  @case ('spend') {
                    <mat-icon>pie_chart</mat-icon>
                  }
                  @case ('save') {
                    <mat-icon>flag</mat-icon>
                  }
                  @case ('bills') {
                    <mat-icon>autorenew</mat-icon>
                  }
                }
              </span>
              <span class="g-copy">
                {{ g.label }}
                <small>{{ g.detail }}</small>
              </span>
              <span class="tick" aria-hidden="true">&#10003;</span>
            </button>
          }
        </div>
      </main>

      <footer class="welcome-foot">
        <button mat-flat-button type="button" class="start" (click)="finish()">
          Start with an account
        </button>
        <p class="fine">Takes about a minute. Your choice only changes what we highlight.</p>
      </footer>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100dvh;
        background: var(--fd-pine);
        color: var(--fd-on-pine);
      }
      .welcome {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        max-width: 560px;
        margin: 0 auto;
        padding: 0 24px;
      }
      .welcome-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 24px 0;
      }
      .wordmark {
        display: block;
        width: 132px;
        height: auto;
      }
      .skip {
        border: 0;
        background: none;
        padding: 4px 0;
        color: var(--fd-on-pine-soft);
        font: inherit;
        font-size: 0.85rem;
        text-decoration: underline;
        text-underline-offset: 2px;
        cursor: pointer;
      }
      .skip:hover,
      .skip:focus-visible {
        color: var(--fd-on-pine);
      }
      .welcome-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding: 24px 0 32px;
      }
      h1 {
        margin: 0;
        font-family: var(--fd-font-display);
        font-size: clamp(1.65rem, 4vw, 2rem);
        font-weight: 600;
        letter-spacing: -0.03em;
        line-height: 1.15;
        max-width: 420px;
      }
      .sub {
        margin: 0;
        color: var(--fd-on-pine-soft);
        font-size: 0.92rem;
        max-width: 400px;
      }
      .goals {
        display: grid;
        gap: 12px;
      }
      .goal {
        display: flex;
        align-items: center;
        gap: 14px;
        width: 100%;
        text-align: left;
        padding: 15px 16px;
        border-radius: 12px;
        cursor: pointer;
        font: inherit;
        font-size: 0.95rem;
        font-weight: 500;
        border: 1px solid color-mix(in srgb, var(--fd-on-pine) 22%, transparent);
        background: color-mix(in srgb, var(--fd-on-pine) 5%, transparent);
        color: var(--fd-on-pine);
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .goal:hover {
        background: color-mix(in srgb, var(--fd-on-pine) 11%, transparent);
      }
      /* Marigold is the selection accent only: a border and a ring, never a
         surface, per the brand book. */
      .goal[aria-pressed='true'] {
        border-color: var(--fd-marigold);
        box-shadow: inset 0 0 0 1px var(--fd-marigold);
      }
      .goal:focus-visible {
        outline: 2px solid var(--fd-marigold);
        outline-offset: 2px;
      }
      .g-icon {
        display: grid;
        place-items: center;
        width: 38px;
        height: 38px;
        flex: none;
        border-radius: 10px;
        background: color-mix(in srgb, var(--fd-on-pine) 12%, transparent);
      }
      .g-icon mat-icon {
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      .g-copy {
        min-width: 0;
      }
      .g-copy small {
        display: block;
        color: var(--fd-on-pine-soft);
        font-size: 0.8rem;
        margin-top: 2px;
      }
      .tick {
        margin-left: auto;
        color: var(--fd-marigold);
        font-weight: 700;
        opacity: 0;
        transition: opacity 0.15s ease;
      }
      .goal[aria-pressed='true'] .tick {
        opacity: 1;
      }
      .welcome-foot {
        display: grid;
        gap: 10px;
        padding: 0 0 26px;
      }
      .start {
        height: 48px;
        /* The one primary on the panel: light ink on pine, per the mock. */
        background: var(--fd-on-pine);
        color: var(--fd-pine);
      }
      .fine {
        margin: 0;
        color: var(--fd-on-pine-soft);
        font-size: 0.78rem;
        text-align: center;
      }
      @media (max-width: 640px) {
        .welcome {
          padding: 0 20px;
        }
        .welcome-body {
          padding: 16px 0 24px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .goal,
        .tick {
          transition: none;
        }
      }
    `,
  ],
})
export class Welcome {
  private readonly onboarding = inject(Onboarding);
  private readonly router = inject(Router);
  private readonly analytics = inject(Analytics);

  readonly goals = GOALS;
  /** The first goal is preselected, so Start always carries a value. */
  readonly selected = signal<OnboardingGoal>('spend');

  select(goal: OnboardingGoal): void {
    this.selected.set(goal);
  }

  /** Stores the choice and moves to account setup. */
  finish(): void {
    this.onboarding.completeWelcome(this.selected());
    this.analytics.event('welcome_complete', { goal: this.selected() });
    void this.router.navigate(['/accounts'], { queryParams: { add: 1 } });
  }
}
