import { Component, computed, input, model, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Subscription } from '../../core/api/api.models';
import { CurrencyMinorPipe } from '../../shared/currency-minor.pipe';
import { localMonth } from '../../shared/spending';
import { RouterLink } from '@angular/router';

@Component({
  imports: [DatePipe, CurrencyMinorPipe, RouterLink],
  selector: 'app-bill-calendar',
  template: `
    <section>
      <header>
        <h2>{{ month() | date: 'MMMM yyyy' }}</h2>
        <button type="button" aria-label="Previous month" (click)="move(-1)">‹</button>
        <button type="button" aria-label="Next month" (click)="move(1)">›</button>
      </header>
      <div class="calendar">
        @for (day of weekdays; track $index) {
          <small>{{ day }}</small>
        }
        @for (day of days(); track day.key) {
          <button
            type="button"
            [style.grid-column-start]="$first ? firstColumn() : null"
            [attr.aria-label]="day.key + (day.names ? ' · ' + day.names : '')"
            [disabled]="!day.names"
            [attr.aria-pressed]="selected() === day.key"
            [attr.aria-current]="day.key === today ? 'date' : null"
            (click)="selected.set(selected() === day.key ? '' : day.key)"
          >
            {{ day.number }}
            @if (day.names) {
              <b>{{ day.names[0] }}</b>
            }
          </button>
        }
      </div>
      <p>
        {{
          selected()
            ? 'Select the date again to clear the filter.'
            : 'Select a marked date to filter charges.'
        }}
      </p>
    </section>
    <section>
      <header>
        <h2>{{ month() | date: 'MMMM' }} charges</h2>
        @if (selected()) {
          <button class="reset" type="button" (click)="selected.set('')">Clear</button>
        }
      </header>
      @for (s of visible(); track s.id) {
        <a
          routerLink="/transactions"
          [queryParams]="{
            type: 'expense',
            accountId: s.accountId,
            categoryId: s.categoryId,
            q: s.accountId || s.categoryId ? null : s.name,
          }"
          [attr.aria-label]="'View related expenses for ' + s.name"
        >
          <span class="date"
            >{{ s.nextPaymentOn | date: 'd'
            }}<small>{{ s.nextPaymentOn | date: 'MMM' }}</small></span
          >
          <span
            >{{ s.name }}<small>{{ s.accountName || 'No account yet' }}</small></span
          >
          <strong>{{ s.amountMinor | currencyMinor: s.currency }}</strong>
          <span aria-hidden="true">›</span>
        </a>
      } @empty {
        <p>No charges scheduled for this month.</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      align-items: start;
      gap: 20px;
    }
    section {
      border: 1px solid var(--fd-line);
      border-radius: 20px;
      background: var(--fd-surface);
      padding: 18px;
    }
    header,
    a {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    h2 {
      margin: 0 auto 0 0;
      font: 650 21px/1.15 var(--fd-font-display);
      letter-spacing: -0.035em;
    }
    button {
      border: 0;
      color: inherit;
      cursor: pointer;
      background: transparent;
      border-radius: 10px;
      font: inherit;
    }
    header button {
      font-size: 23px;
      min-width: 40px;
      min-height: 44px;
    }
    .reset {
      font-size: 14px;
    }
    .calendar {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 3px;
      text-align: center;
    }
    .calendar button {
      min-height: 52px;
      font-size: 15px;
      display: flex;
      align-items: center;
      flex-direction: column;
      padding: 6px 0 0;
    }
    .calendar button:disabled {
      cursor: default;
      opacity: 1;
    }
    .calendar button:enabled,
    .date {
      background: color-mix(in srgb, var(--fd-good) 16%, var(--fd-surface));
      font-weight: 650;
    }
    .calendar button[aria-current] {
      outline: 1px dashed var(--fd-ink-soft);
      outline-offset: -1px;
    }
    .calendar button[aria-pressed='true'],
    .calendar button:enabled:hover {
      outline: 2px solid var(--fd-good);
    }
    b {
      margin-top: 3px;
      background: var(--fd-pine);
      color: white;
      border-radius: 50%;
      font-size: 12px;
      line-height: 20px;
      width: 20px;
    }
    small,
    p {
      display: block;
      color: var(--fd-ink-soft);
      font-size: 13px;
      font-weight: 400;
      margin: 4px 0 0;
    }
    .calendar small {
      margin: 12px 0;
    }
    p {
      margin-top: 12px;
    }
    a {
      min-height: 68px;
      border-top: 1px solid var(--fd-line);
      font-weight: 600;
      color: inherit;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    a:hover {
      text-decoration: underline;
    }
    .date {
      text-align: center;
      flex: 0 0 40px;
      padding: 5px 0;
      border-radius: 10px;
    }
    .date small {
      margin: 0;
    }
    strong {
      margin-left: auto;
      text-align: right;
      font-size: 15px;
    }
    @media (max-width: 940px) {
      :host {
        grid-template-columns: 100%;
        gap: 14px;
      }
      section {
        padding: 15px;
      }
    }
  `,
})
export class BillCalendar {
  readonly bills = input.required<Subscription[]>();
  readonly weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  private readonly now = new Date();
  readonly today = localMonth(this.now) + '-' + String(this.now.getDate()).padStart(2, '0');
  readonly month = signal(new Date(this.now.getFullYear(), this.now.getMonth(), 1));
  readonly selected = model('');
  readonly firstColumn = computed(() => this.month().getDay() || 7);
  readonly scheduled = computed(() =>
    this.bills()
      .filter((b) => b.isActive && b.nextPaymentOn.startsWith(localMonth(this.month()) + '-'))
      .sort((a, b) => a.nextPaymentOn.localeCompare(b.nextPaymentOn)),
  );
  readonly visible = computed(() =>
    this.scheduled().filter((b) => !this.selected() || b.nextPaymentOn === this.selected()),
  );
  readonly days = computed(() => {
    const month = this.month();
    const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length }, (_, i) => {
      const key = localMonth(month) + '-' + String(i + 1).padStart(2, '0');
      return {
        key,
        number: i + 1,
        names: this.scheduled()
          .filter((b) => b.nextPaymentOn === key)
          .map((b) => b.name)
          .join(', '),
      };
    });
  });
  move(offset: number) {
    this.selected.set('');
    this.month.update((date) => new Date(date.getFullYear(), date.getMonth() + offset, 1));
  }
}
