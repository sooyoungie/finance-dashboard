import { Component, inject } from '@angular/core';
import { NavigationStart, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from './core/auth/auth.service';
import { OnboardingSync } from './core/onboarding-sync';
import { ThemeSync } from './core/theme-sync';
import { Analytics } from './core/analytics';
import { BootScreen } from './shared/boot-screen';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BootScreen],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">Skip to content</a>
    <router-outlet />

    <!-- Shown only while the guard is restoring a session on a hard reload, so
         the user sees a calm "coming back" screen instead of a white flash. -->
    @if (auth.restoring()) {
      <app-boot-screen kind="checking" />
    } @else if (auth.failedRestoreUrl(); as failedUrl) {
      @if (failedUrl === '/') {
        <div class="offline-bar" role="status">
          <span>Could not reach Fincodi. You can still browse this page.</span>
          <button type="button" class="offline-retry" (click)="retry()">Try again</button>
          <button
            type="button"
            class="offline-dismiss"
            aria-label="Dismiss"
            (click)="auth.failedRestoreUrl.set(null)"
          >
            ×
          </button>
        </div>
      } @else {
        <app-boot-screen kind="offline" (retry)="retryProtected(failedUrl)" />
      }
    }
  `,
  styles: `
    .offline-bar {
      position: fixed;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%);
      z-index: 900;
      display: flex;
      align-items: center;
      gap: 12px;
      width: max-content;
      box-sizing: border-box;
      max-width: calc(100vw - 24px);
      padding: 10px 14px;
      border-radius: 24px;
      background: var(--fd-pine, #17382a);
      color: #f4f0e3;
      font-size: 0.85rem;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
    }
    @media (max-width: 540px) {
      .offline-bar {
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 4px;
        bottom: max(12px, env(safe-area-inset-bottom));
      }
      .offline-bar span {
        flex-basis: 100%;
      }
    }
    .offline-bar span {
      overflow-wrap: anywhere;
    }
    .offline-retry {
      flex: none;
      min-height: 44px;
      padding: 6px 12px;
      border: 0;
      border-radius: 999px;
      background: #f4bc52;
      color: #122d20;
      font: inherit;
      font-weight: 650;
      cursor: pointer;
    }
    .offline-dismiss {
      flex: none;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      font-size: 1.05rem;
      line-height: 1;
      cursor: pointer;
    }
  `,
})
export class App {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  constructor() {
    // A previous failure must not cover login, signup or another successful page.
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (!(event instanceof NavigationStart)) return;
      if (this.auth.failedRestoreUrl() === '/' && event.url.split(/[?#]/)[0] === '/') return;
      this.auth.failedRestoreUrl.set(null);
    });
  }

  retryProtected(url: string): void {
    void this.router.navigateByUrl(url, { replaceUrl: true });
  }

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
