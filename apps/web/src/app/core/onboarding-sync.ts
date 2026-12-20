import { effect, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth/auth.service';
import { Onboarding, OnboardingState } from './onboarding';
import { OnboardingApi } from './api/onboarding.api';

/**
 * Cross-device sync for onboarding state. When a user signs in (or a session
 * is restored), the server copy is merged over this device's local copy, so
 * a dismissal on the phone also hides the welcome and the checklist on the
 * laptop. Every local write is pushed afterwards, so this device's changes
 * reach the other one.
 *
 * The merge is deliberately one-directional per field, per sign-in: the
 * server wins on everything it has, and a `true` dismissal can only ever
 * become `true`. Local-only changes made while signed out stay in local
 * storage and win only on fields the server has never stored. When the API
 * is unreachable, nothing fails visibly: the local state still works and the
 * next sign-in retries the merge.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingSync {
  private readonly auth = inject(AuthService);
  private readonly onboarding = inject(Onboarding);
  private readonly api = inject(OnboardingApi);

  /** The user id the loaded server state belongs to; guards double loads. */
  private loadedFor: string | null = null;
  /** The local reset for an empty server row is only done once per user. */
  private resetFor: string | null = null;
  /** Set while a pull or a push is in flight, so they cannot interleave. */
  private pulling = false;
  private pushing = false;

  constructor() {
    // The user signal flips on login/register/restore/logout, so this one
    // effect covers every entry path, including a hard reload with a session.
    effect(() => {
      const user = this.auth.user();
      if (user) {
        void this.pull(user.id);
      } else {
        this.loadedFor = null;
      }
    });

    effect(() => {
      const state = this.onboarding.state();
      if (this.auth.user() && this.loadedFor && !this.pulling) {
        void this.push(state);
      }
    });
  }

  private async pull(userId: string): Promise<void> {
    if (this.loadedFor === userId) {
      return;
    }
    this.pulling = true;
    this.loadedFor = userId;
    try {
      const remote = await firstValueFrom(this.api.get());
      // The user may have signed out while the request was in flight.
      if (this.auth.user()?.id !== userId) {
        return;
      }
      // A brand-new account has an empty server row. The merge below would
      // keep whatever this browser holds, which is the previous account's
      // state, so drop it once before the first merge instead of adopting it.
      if (
        !remote.dismissed &&
        remote.goal === null &&
        remote.hintsSeen.length === 0 &&
        this.resetFor !== userId
      ) {
        this.onboarding.reset();
        this.resetFor = userId;
      }
      const local = this.onboarding.state();
      const merged: OnboardingState = {
        dismissed: remote.dismissed || local.dismissed,
        // Welcome-seen is a latched local fact about this browser: the server
        // row of the API version without the field simply has no opinion.
        welcomeSeen: remote.welcomeSeen || local.welcomeSeen,
        goal: remote.goal ?? local.goal,
        hintsSeen: Array.from(new Set([...remote.hintsSeen, ...local.hintsSeen])),
      };
      this.onboarding.replace(merged);
      this.pulling = false;
      // Store the merge only when it differs: an unchanged user gets no PUT.
      // welcomeSeen is deliberately not compared: it is a local-only flag and
      // pushing it would put an opinion into a row the reset guard treats as
      // still empty.
      if (
        merged.dismissed !== remote.dismissed ||
        merged.goal !== remote.goal ||
        merged.hintsSeen.length !== remote.hintsSeen.length
      ) {
        await this.push(merged);
      }
    } catch {
      this.pulling = false;
      // Offline or the API is old: the local state stands. The next local
      // write is still pushed, and the next sign-in retries the pull.
    }
  }

  private async push(state: OnboardingState): Promise<void> {
    if (this.pushing) {
      return;
    }
    this.pushing = true;
    try {
      const saved = await firstValueFrom(
        this.api.update({
          dismissed: state.dismissed,
          goal: state.goal,
          hintsSeen: state.hintsSeen,
        }),
      );
      // A concurrent change between the read and the answer is re-pushed by
      // the state effect, because the signal holds the newer value already.
      if (
        saved.dismissed !== this.onboarding.state().dismissed ||
        saved.goal !== this.onboarding.state().goal ||
        saved.hintsSeen.length !== this.onboarding.state().hintsSeen.length
      ) {
        this.pushing = false;
        await this.push(this.onboarding.state());
      }
      // The reset and the welcome-seen flag never reach the API: they are
      // local-only, so the empty check above stays reliable for the next
      // sign-in and the server row is only ever written by a real merge.
    } catch {
      // The local state stands; the next sign-in or write retries.
    } finally {
      this.pushing = false;
    }
  }
}
