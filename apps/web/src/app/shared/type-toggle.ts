import { Component, ElementRef, input, model, viewChildren } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TransactionType } from '../core/api/api.models';

interface TypeOption {
  value: TransactionType;
  label: string;
  icon: string;
}

/**
 * Segmented pill control for picking expense / income / transfer.
 * Replaces the stock Material button toggle with a style that matches the
 * "quiet ledger" design system: one raised chip inside a soft track, flat per
 * the brand book (no shadows on controls).
 */
@Component({
  selector: 'fd-type-toggle',
  imports: [MatIconModule],
  template: `
    <div class="track" role="radiogroup" [attr.aria-label]="ariaLabel()">
      @for (option of options; track option.value) {
        <button
          #chipRef
          type="button"
          class="chip"
          role="radio"
          [class.is-active]="value() === option.value"
          [attr.aria-checked]="value() === option.value"
          [attr.tabindex]="value() === option.value ? 0 : -1"
          (click)="pick(option.value)"
          (keydown.arrowleft)="step(-1, $event)"
          (keydown.arrowright)="step(1, $event)"
        >
          <mat-icon>{{ option.icon }}</mat-icon>
          <span>{{ option.label }}</span>
        </button>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .track {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 3px;
        border: 1px solid var(--fd-line);
        border-radius: 999px;
        background: var(--fd-surface-2);
        max-width: 100%;
      }

      .chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 0;
        padding: 7px 16px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--fd-ink-soft);
        font-family: var(--fd-font-body);
        font-size: 0.85rem;
        font-weight: 600;
        line-height: 1.2;
        white-space: nowrap;
        cursor: pointer;
        transition:
          background-color 0.18s ease,
          color 0.18s ease;
      }

      .chip mat-icon {
        width: 17px;
        height: 17px;
        font-size: 17px;
      }

      .chip:hover {
        color: var(--fd-ink);
        background: color-mix(in srgb, var(--fd-ink) 6%, transparent);
      }

      .chip.is-active {
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
        /* Brand book: buttons carry no shadows; the raised-chip look comes
           from the colour step against the track, not an elevation. */
        box-shadow: none;
      }

      .chip.is-active:hover {
        background: var(--mat-sys-primary);
        color: var(--mat-sys-on-primary);
      }

      .chip:focus-visible {
        outline: 2px solid var(--fd-marigold);
        outline-offset: 1px;
      }

      @media (max-width: 640px) {
        .track {
          display: flex;
          width: 100%;
        }

        .chip {
          flex: 1 1 0;
          padding: 10px 8px;
          font-size: 0.8rem;
          gap: 4px;
        }

        .chip mat-icon {
          width: 16px;
          height: 16px;
          font-size: 16px;
        }
      }
    `,
  ],
})
export class TypeToggle {
  /** Two-way bound selection, e.g. [(value)]="form.type". */
  readonly value = model.required<TransactionType>();
  readonly ariaLabel = input('Transaction type');

  private readonly chipRefs = viewChildren<ElementRef<HTMLButtonElement>>('chipRef');

  protected readonly options: TypeOption[] = [
    { value: 'expense', label: 'Expense', icon: 'trending_down' },
    { value: 'income', label: 'Income', icon: 'trending_up' },
    { value: 'transfer', label: 'Transfer', icon: 'swap_horiz' },
  ];

  protected pick(value: TransactionType): void {
    if (this.value() !== value) {
      this.value.set(value);
    }
  }

  /** Arrow keys move the selection, matching radio-group behaviour. */
  protected step(direction: 1 | -1, event: Event): void {
    event.preventDefault();
    const index = this.options.findIndex((o) => o.value === this.value());
    const next = (index + direction + this.options.length) % this.options.length;
    this.value.set(this.options[next].value);
    // Roving tabindex moves to the new chip, so move DOM focus with it.
    this.chipRefs()[next]?.nativeElement.focus();
  }
}
