import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * A first-time hint: one plain-language sentence at the top of a screen,
 * shown until the user taps Got it. It never blocks content and never
 * returns on that screen once acknowledged.
 */
@Component({
  selector: 'fd-first-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="hint" role="note">
      <mat-icon aria-hidden="true">info</mat-icon>
      <p><ng-content /></p>
      <button mat-button type="button" class="ok" (click)="ack.emit()">Got it</button>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .hint {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border: 1px solid color-mix(in srgb, var(--fd-marigold) 45%, transparent);
        border-radius: 12px;
        background: color-mix(in srgb, var(--fd-marigold) 12%, var(--fd-surface));
      }
      mat-icon {
        flex: none;
        color: var(--fd-marigold);
        font-size: 1.15rem;
        width: 1.15rem;
        height: 1.15rem;
        margin-top: 1px;
      }
      p {
        margin: 0;
        font-size: 0.88rem;
        line-height: 1.45;
        color: var(--fd-ink);
        min-width: 0;
      }
      .ok {
        margin-left: auto;
        flex: none;
        align-self: center;
        color: var(--fd-pine);
        font-weight: 600;
      }
      /* Dark theme: the tinted surface drops away and the marigold rule from
         the warning mark takes over, per the spec's visual notes. */
      :host-context(.dark) .hint {
        background: var(--fd-surface-2);
      }
      :host-context(.dark) p {
        color: var(--fd-marigold);
      }
      @media (max-width: 640px) {
        .hint {
          flex-wrap: wrap;
        }
        p {
          flex: 1 1 0;
        }
        .ok {
          margin-left: 0;
        }
      }
    `,
  ],
})
export class FirstHint {
  readonly ack = output<void>();
}
