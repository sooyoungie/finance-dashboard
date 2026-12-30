import { Component, input, output } from '@angular/core';

/**
 * Branded boot / retry frame shown while the session check runs or when it
 * could not reach the server. Kept as its own component so the root can render
 * a normal page underneath it.
 */
@Component({
  selector: 'app-boot-screen',
  template: `
    <div
      class="boot"
      [attr.role]="kind() === 'checking' ? 'status' : 'alert'"
      [attr.aria-live]="kind() === 'checking' ? 'polite' : null"
    >
      <div class="boot-card">
        <img class="boot-mark" src="brand/app-icon.svg" alt="" width="40" height="40" />
        <strong>{{ kind() === 'checking' ? 'Fincodi' : "Can't reach Fincodi" }}</strong>
        <span class="boot-note">{{
          kind() === 'checking'
            ? 'Restoring your session…'
            : 'Your session could not be checked. Your data has not changed.'
        }}</span>
        @if (kind() === 'checking') {
          <span class="boot-bar" aria-hidden="true"></span>
        } @else {
          <button type="button" class="boot-retry" (click)="retry.emit()">Try again</button>
        }
      </div>
    </div>
  `,
  styles: `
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
})
export class BootScreen {
  readonly kind = input<'checking' | 'offline'>('checking');

  readonly retry = output<void>();
}
