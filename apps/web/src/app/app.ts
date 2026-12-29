import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { OnboardingSync } from './core/onboarding-sync';
import { ThemeSync } from './core/theme-sync';
import { Analytics } from './core/analytics';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">Skip to content</a>
    <router-outlet />

    <!-- Shown only while the guard is restoring a session on a hard reload, so
         the user sees a calm "coming back" screen instead of a white flash. -->
    @if (auth.restoring()) {
      <div class="boot" role="status" aria-live="polite">
        <div class="boot-card">
          <img
            class="boot-mark"
            src="brand/app-icon.svg"
            alt=""
            width="40"
            height="40"
          />
          <strong>Fincodi</strong>
          <span class="boot-note">Restoring your session…</span>
          <span class="boot-bar" aria-hidden="true"></span>
        </div>
      </div>
    }

    <!-- The session could not be checked: offline, or the server did not
         answer. Blocking the screen is the honest choice: entering with no
         user shows an empty account and a wall of failed requests. -->
    @if (auth.restoreFailed()) {
      <div class="boot" role="alert">
        <div class="boot-card">
          <img
            class="boot-mark"
            src="brand/app-icon.svg"
            alt=""
            width="40"
            height="40"
          />
          <strong>Can't reach Fincodi</strong>
          <span class="boot-note">Your session could not be checked. Your data has not changed.</span>
          <button type="button" class="boot-retry" (click)="retry()">Try again</button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .boot {
        position: fixed;
        inset: 0;
        z-index: 900;
        display: grid;
        place-items: center;
        background: var(--fd-bg);
      }
      .boot-card {
        display: grid;
        justify-items: center;
        gap: 6px;
        text-align: center;
      }
      .boot-mark {
        display: block;
        width: 40px;
        height: 40px;
        margin-bottom: 6px;
      }
      .boot-card strong {
        font-size: 1.1rem;
        letter-spacing: 0.01em;
        color: var(--fd-ink);
      }
      .boot-note {
        font-size: 0.82rem;
        color: var(--fd-ink-soft);
      }
      .boot-retry {
        margin-top: 16px;
        padding: 9px 18px;
        border: 1px solid var(--fd-line-strong);
        border-radius: 10px;
        background: var(--fd-surface);
        color: var(--fd-ink);
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      .boot-bar {
        display: block;
        width: 132px;
        height: 4px;
        margin-top: 14px;
        border-radius: 999px;
        background: linear-gradient(
          90deg,
          var(--fd-surface-3) 0%,
          var(--fd-marigold) 50%,
          var(--fd-surface-3) 100%
        );
        background-size: 200% 100%;
        animation: fd-boot 1.3s ease-in-out infinite;
      }
      @keyframes fd-boot {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .boot-bar {
          animation: none;
        }
      }
    `,
  ],
})
export class App {
  readonly auth = inject(AuthService);
  // Instantiated here so the sync lives as long as the app itself: it pulls
  // on session restore and pushes every onboarding change, with no UI.
  private readonly onboardingSync = inject(OnboardingSync);
  // Same lifetime rule: applies the account theme on sign-in and restore.
  private readonly themeSync = inject(ThemeSync);
  // Listens to the router for the whole app lifetime and loads gtag.js on the
  // first navigation when a measurement ID is configured.
  private readonly analytics = inject(Analytics);

  /**
   * The app is served from `/`, and `<base href="/">` makes a bare `#main`
   * link resolve to `/#main`, which leaves the current page. So the jump is
   * done here: focus the main landmark in place, no navigation.
   */
  skipToMain(event: Event): void {
    const main = document.getElementById('main');
    if (!main) {
      return;
    }
    event.preventDefault();
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start' });
  }

  /** Re-runs the session restore that could not reach the server. */
  retry(): void {
    window.location.reload();
  }
}
