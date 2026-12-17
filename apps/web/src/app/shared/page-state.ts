import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

export type PageStateKind = 'loading' | 'error' | 'empty';

/**
 * One state surface for every feature: loading, broken and empty are three
 * different screens with different words. Loading is a skeleton in the shape
 * of the content, so the page never renders "Rp 0" before the data arrives.
 */
@Component({
  selector: 'fd-page-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @switch (kind()) {
      @case ('loading') {
        <div class="state loading" role="status" [attr.aria-busy]="true">
          <span class="sr-only">Loading</span>
          @for (row of skeletonRows(); track $index) {
            <span class="skeleton" [style.width.%]="row"></span>
          }
        </div>
      }
      @case ('error') {
        <div class="state error" role="alert">
          <mat-icon aria-hidden="true">cloud_off</mat-icon>
          <div class="body">
            <strong>{{ title() || "Couldn't load this" }}</strong>
            <p class="detail">{{ message() || 'The server did not answer. Your numbers have not changed.' }}</p>
            @if (retryLabel()) {
              <button mat-stroked-button type="button" (click)="retry.emit()">
                <mat-icon>refresh</mat-icon>
                {{ retryLabel() }}
              </button>
            }
          </div>
        </div>
      }
      @case ('empty') {
        <div class="state empty">
          <mat-icon aria-hidden="true">{{ icon() || 'inbox' }}</mat-icon>
          <div class="body">
            <strong>{{ title() }}</strong>
            @if (message()) {
              <p class="detail">{{ message() }}</p>
            }
          </div>
        </div>
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .state {
        display: flex;
        gap: 14px;
        padding: 18px;
        border: 1px solid var(--fd-line);
        border-radius: 12px;
        background: var(--fd-surface-2);
      }
      .state.loading {
        flex-direction: column;
        gap: 10px;
      }
      .skeleton {
        display: block;
        height: 14px;
        border-radius: 6px;
        background: linear-gradient(
          90deg,
          var(--fd-surface-3) 0%,
          color-mix(in srgb, var(--fd-surface-3) 55%, var(--fd-line-strong)) 50%,
          var(--fd-surface-3) 100%
        );
        background-size: 200% 100%;
        animation: fd-shimmer 1.4s ease-in-out infinite;
      }
      .skeleton:first-of-type {
        height: 22px;
        width: 40%;
      }
      @keyframes fd-shimmer {
        0% {
          background-position: 100% 0;
        }
        100% {
          background-position: -100% 0;
        }
      }
      .state.error {
        align-items: flex-start;
        border-color: color-mix(in srgb, var(--fd-brick) 35%, var(--fd-line));
        background: color-mix(in srgb, var(--fd-brick) 7%, var(--fd-surface));
      }
      .state.error mat-icon {
        color: var(--fd-brick);
      }
      .state.empty {
        align-items: flex-start;
      }
      .state mat-icon {
        flex: none;
        color: var(--fd-ink-soft);
      }
      .body {
        min-width: 0;
      }
      strong {
        display: block;
        font-weight: 600;
      }
      .detail {
        margin: 4px 0 0;
        color: var(--fd-ink-soft);
        font-size: 0.88rem;
        line-height: 1.45;
      }
      .state.error button {
        margin-top: 10px;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
        border: 0;
      }
      @media (prefers-reduced-motion: reduce) {
        .skeleton {
          animation: none;
        }
      }
    `,
  ],
})
export class PageState {
  readonly kind = input.required<PageStateKind>();
  readonly title = input('');
  readonly message = input('');
  readonly icon = input('inbox');
  readonly retryLabel = input('Try again');
  /** Relative widths per skeleton line; defaults read like a list of rows. */
  readonly rows = input('96,84,72');
  readonly retry = output<void>();

  readonly skeletonRows = computed(() => {
    const widths = this.rows()
      .split(',')
      .map((w) => Number(w.trim()))
      .filter((w) => Number.isFinite(w) && w > 0);
    return widths.length ? widths : [96, 84, 72];
  });
}
