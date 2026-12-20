import { Directive, ElementRef, forwardRef, HostListener, OnInit, input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Formats a number input as Indonesian currency while the user types, so a
 * phone user sees "1.000.000" instead of "100000" and cannot mistake one
 * hundred thousand for one million. The model value stays a plain number:
 * only what is on screen is grouped with periods.
 *
 * IDR rupiah fields are whole rupiah: every non-digit is stripped and the
 * rest grouped ("1.234.567"). Rate fields pass [decimals]="2" and keep the
 * user's own decimal point, written with a comma in Indonesian style
 * ("15.875,50"), because a "." there would be ambiguous with grouping.
 */
@Directive({
  selector: 'input[fdMoney]',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => MoneyInput),
      multi: true,
    },
  ],
})
export class MoneyInput implements ControlValueAccessor, OnInit {
  /** Decimals the field carries, e.g. a rate keeps two. */
  readonly decimals = input<number | null>(null);
  /** Whether the field holds a whole-rupiah IDR amount. */
  readonly idr = input(true);

  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private readonly el: ElementRef<HTMLInputElement>) {}

  ngOnInit(): void {
    // Phones get a numeric pad; type=text stops browsers from stripping the
    // grouping dots the way a number field would.
    this.el.nativeElement.setAttribute('inputmode', this.fractionLength() > 0 ? 'decimal' : 'numeric');
    this.el.nativeElement.setAttribute('autocomplete', 'off');
    const initial = this.el.nativeElement.value ? Number(this.el.nativeElement.value) : null;
    this.writeView(initial);
  }

  @HostListener('input')
  handleInput(): void {
    const raw = this.el.nativeElement.value;
    if (this.fractionLength() > 0) {
      const negative = raw.trim().startsWith('-');
      // A period the user typed is a decimal marker here (the input carries
      // no grouping dots), so it becomes the Indonesian comma. Only digits
      // and the first decimal marker survive; the last marker wins.
      const cleaned = raw.replace(/\./g, ',').replace(/[^0-9,]/g, '');
      const firstComma = cleaned.indexOf(',');
      const whole = (firstComma === -1 ? cleaned : cleaned.slice(0, firstComma)).replace(/^0+(?=\d)/, '');
      const fraction = firstComma === -1 ? '' : cleaned.slice(firstComma + 1).replace(/[^0-9]/g, '').slice(0, 2);
      const grouped = groupDigits(whole || '0');
      const shown = negative ? `-${grouped}${fraction ? ',' + fraction : ''}` : `${grouped}${fraction ? ',' + fraction : ''}`;
      this.el.nativeElement.value = shown;
      const value = Number(`${whole || '0'}.${fraction || '0'}`);
      this.onChange(negative ? -value : value === 0 && !fraction && !whole ? null : value);
      return;
    }
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) {
      this.el.nativeElement.value = '';
      this.onChange(null);
      return;
    }
    this.el.nativeElement.value = groupDigits(digits);
    this.onChange(Number(digits));
  }

  @HostListener('blur')
  handleBlur(): void {
    this.onTouched();
  }

  writeValue(value: number | null | undefined): void {
    this.writeView(
      value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value),
    );
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.el.nativeElement.disabled = disabled;
  }

  /** Decimals a field keeps: explicit, or none for an IDR amount. */
  private fractionLength(): number {
    const decimals = this.decimals();
    return decimals === null ? (this.idr() ? 0 : 2) : decimals;
  }

  /** Draws the stored number back with grouping after a reset or edit. */
  private writeView(value: number | null): void {
    if (value === null) {
      this.el.nativeElement.value = '';
      return;
    }
    const fractionLength = this.fractionLength();
    if (fractionLength > 0) {
      const fixed = Math.abs(value).toFixed(fractionLength);
      const [whole, fraction] = fixed.split('.');
      const shown = `${groupDigits(whole)}${fraction ? ',' + fraction : ''}`;
      this.el.nativeElement.value = value < 0 ? `-${shown}` : shown;
      return;
    }
    this.el.nativeElement.value = groupDigits(String(Math.round(value)));
  }
}

/** Indonesian grouping: 1234567 -> "1.234.567". */
export function groupDigits(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
