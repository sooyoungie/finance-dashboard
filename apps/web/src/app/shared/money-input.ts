import { Directive, ElementRef, forwardRef, HostListener, OnInit, input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Formats a number input as Indonesian currency while the user types, so a
 * phone user sees "1.000.000" instead of "100000" and cannot mistake one
 * hundred thousand for one million. The model value stays a plain number:
 * only what is on screen is grouped with periods.
 *
 * Three field shapes:
 * - IDR amounts (default): whole rupiah, digits grouped ("1.234.567"),
 *   leading zeros dropped ("007" reads as 7).
 * - Decimal fields ([decimals]="2", e.g. rates): the user's period becomes
 *   the Indonesian comma ("15.875,5"), because a "." there would be
 *   ambiguous with grouping. Every typed fraction digit stays while
 *   typing; on blur the value rounds to the field's decimals.
 * - Plain quantity fields ([plain], e.g. investment units): no grouping
 *   and a period decimal ("1500.25"), because units are a count, not
 *   money, and a comma there reads as a thousands separator.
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
  /** Quantity field: no grouping, a period decimal, not money styling. */
  readonly plain = input(false);

  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private readonly el: ElementRef<HTMLInputElement>) {}

  ngOnInit(): void {
    // Phones get a numeric pad; type=text stops browsers from stripping the
    // grouping dots the way a number field would.
    this.el.nativeElement.setAttribute(
      'inputmode',
      this.fractionLength() > 0 ? 'decimal' : 'numeric',
    );
    this.el.nativeElement.setAttribute('autocomplete', 'off');
    const initial = this.el.nativeElement.value ? Number(this.el.nativeElement.value) : null;
    this.writeView(initial);
  }

  @HostListener('input')
  handleInput(): void {
    const raw = this.el.nativeElement.value;
    if (this.plain()) {
      const negative = raw.trim().startsWith('-');
      const cleaned = raw.replace(/[^0-9.]/g, '');
      const firstDot = cleaned.indexOf('.');
      // Leading zeros are noise: "007" and "0.5" keep one zero, "00.5" one.
      const whole = (firstDot === -1 ? cleaned : cleaned.slice(0, firstDot)).replace(/^0+(?=\d)/, '');
      const fraction = firstDot === -1 ? '' : cleaned.slice(firstDot + 1).replace(/[^0-9]/g, '');
      const shown = `${whole || '0'}${fraction ? '.' + fraction : ''}`;
      this.el.nativeElement.value = negative ? `-${shown}` : shown;
      const value = Number(`${whole || '0'}.${fraction || '0'}`);
      this.onChange(negative ? -value : value === 0 && !fraction && !whole ? null : value);
      return;
    }
    if (this.fractionLength() > 0) {
      const negative = raw.trim().startsWith('-');
      // A period the user typed is a decimal marker here (the input carries
      // no grouping dots), so it becomes the Indonesian comma. Only digits
      // and the first decimal marker survive; the last marker wins.
      const cleaned = raw.replace(/\./g, ',').replace(/[^0-9,]/g, '');
      const firstComma = cleaned.indexOf(',');
      const whole = (firstComma === -1 ? cleaned : cleaned.slice(0, firstComma)).replace(/^0+(?=\d)/, '');
      // Every typed fraction digit stays while typing; the blur rounds to
      // the field's decimals, so "1,2345" is not cut off under the cursor.
      const fraction = firstComma === -1 ? '' : cleaned.slice(firstComma + 1).replace(/[^0-9]/g, '');
      const grouped = groupDigits(whole || '0');
      const shown = `${grouped}${fraction ? ',' + fraction : ''}`;
      this.el.nativeElement.value = negative ? `-${shown}` : shown;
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
    // "000786867876" is one number, not a padded counter: drop the leading
    // zeros so the field never shows "000.786.867.876".
    const trimmed = digits.replace(/^0+(?=\d)/, '');
    this.el.nativeElement.value = groupDigits(trimmed);
    this.onChange(Number(trimmed));
  }

  @HostListener('blur')
  handleBlur(): void {
    // Round a decimal field to its decimals now that typing is done, so the
    // stored value matches what the field shows. Reads the parsed value
    // back through writeView, which formats with the field's shape.
    const raw = this.el.nativeElement.value;
    const parsed = raw.trim() === '' ? null : Number(raw.replace(/\./g, '').replace(',', '.'));
    if (parsed !== null && !Number.isNaN(parsed)) {
      this.writeView(parsed);
    }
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
    if (this.plain()) {
      // Keep the stored precision: a units value of 1500.25 shows as typed.
      const shown = String(value);
      this.el.nativeElement.value = shown;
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
