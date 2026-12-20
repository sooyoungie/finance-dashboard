import { Injectable, signal } from '@angular/core';

export type OnboardingGoal = 'spend' | 'save' | 'bills';

interface OnboardingState {
  /** The welcome screen or the checklist's Hide button was used. */
  dismissed: boolean;
  /** Which welcome goal was picked, if any. */
  goal: OnboardingGoal | null;
  /** Screen keys whose first-time hint was acknowledged. */
  hintsSeen: string[];
}

export type { OnboardingState };

const STORAGE_KEY = 'fd.onboarding';

const EMPTY: OnboardingState = { dismissed: false, goal: null, hintsSeen: [] };

function read(): OnboardingState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...EMPTY };
    }
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      dismissed: parsed.dismissed === true,
      goal:
        parsed.goal === 'spend' || parsed.goal === 'save' || parsed.goal === 'bills'
          ? parsed.goal
          : null,
      hintsSeen: Array.isArray(parsed.hintsSeen)
        ? parsed.hintsSeen.filter((h): h is string => typeof h === 'string')
        : [],
    };
  } catch {
    // Storage blocked or unreadable: run without persistence. The hints and
    // the checklist then show for this tab only, which is the safe direction.
    return { ...EMPTY };
  }
}

/**
 * First-run state for phase 1 of onboarding: the Overview checklist card and
 * the per-screen first-time hints. Everything lives in one localStorage key,
 * so there is no API change and no migration; completion of the checklist
 * steps is derived from app data where it is rendered, never stored here.
 */
@Injectable({ providedIn: 'root' })
export class Onboarding {
  readonly state = signal<OnboardingState>(read());

  /**
   * Replaces the whole state with a trusted value: the sync service calls it
   * with a merge of the server copy and this device's copy. Direct callers
   * (welcome, hints, the checklist) keep using the write methods, which also
   * persist locally and are pushed to the server by the sync service.
   */
  replace(state: OnboardingState): void {
    this.write(state);
  }

  dismiss(): void {
    this.write({ ...this.state(), dismissed: true });
  }

  /**
   * End of the welcome screen: the goal is stored and the welcome is marked
   * seen. This is the same dismissal bit the checklist uses, so the card
   * never shows again after the user has already been through setup here.
   */
  completeWelcome(goal: OnboardingGoal): void {
    this.write({ ...this.state(), dismissed: true, goal });
  }

  setGoal(goal: OnboardingGoal): void {
    this.write({ ...this.state(), goal });
  }

  hasHint(screen: string): boolean {
    return this.state().hintsSeen.includes(screen);
  }

  markHint(screen: string): void {
    if (this.hasHint(screen)) {
      return;
    }
    this.write({ ...this.state(), hintsSeen: [...this.state().hintsSeen, screen] });
  }

  private write(state: OnboardingState): void {
    this.state.set(state);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // The in-memory signal still holds the choice for this tab.
    }
  }
}
