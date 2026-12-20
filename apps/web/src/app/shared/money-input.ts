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
 * - Decimal fields ([decimals]="2", e.g. currency amounts and rates): the
 *   user's period becomes the Indonesian comma ("15.875,5"), because a "."
 *   there would be ambiguous with grouping. The comma is a decimal marker,
 *   not a fixed two-place cap: "7,693242343" keeps every typed digit while
 *   typing and on blur; nothing rounds.
 * - Plain quantity fields ([plain], e.g. investment units): no grouping
 *   and a period decimal ("1500.25"), because units are a count, not
 *   money, and a comma there reads as a thousands separator.
 * - Comma-grouped fields ([commaGroup], e.g. the currency converter): the
 *   user's comma is a thousands separator, US style ("78,929,030"), and a
 *   period is a decimal marker ("30,000.5" stays "30,000.5"). Some people
 *   write money the other way round; the field follows them.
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
  /** US-style money field: commas group thousands, a period is decimal. */
  readonly commaGroup = input(false);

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
    if (this.commaGroup()) {
      // US-style money: commas group the whole part, a period is the decimal
      // marker, so "78929030" reads "78,929,030" and "30000.5" stays itself.
      const negative = raw.trim().startsWith('-');
      const cleaned = raw.replace(/[^0-9.,]/g, '');
      const lastDot = cleaned.lastIndexOf('.');
      const wholeRaw = lastDot === -1 ? cleaned.replace(/,/g, '') : cleaned.slice(0, lastDot).replace(/,/g, '');
      const fraction = lastDot === -1 ? '' : cleaned.slice(lastDot + 1).replace(/[^0-9]/g, '');
      const whole = wholeRaw.replace(/^0+(?=\d)/, '');
      const shown = `${groupCommas(whole || '0')}${fraction ? '.' + fraction : ''}`;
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
    // Redraw the parsed value, keeping every typed digit: this is a currency
    // amount, not a fixed-precision rate, so "7,693242343" must not become
    // "7,69" when the field loses focus.
    const raw = this.el.nativeElement.value;
    const parsed = this.parse(raw);
    if (parsed !== null) {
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

  /** Reads the on-screen value back as a number, or null when it is empty. */
  private parse(raw: string): number | null {
    const text = raw.trim();
    if (text === '') {
      return null;
    }
    if (this.commaGroup()) {
      // Commas are grouping here, the period is the decimal marker.
      const value = Number(text.replace(/,/g, ''));
      return Number.isNaN(value) ? null : value;
    }
    const value = Number(text.replace(/\./g, '').replace(',', '.'));
    return Number.isNaN(value) ? null : value;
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
    if (this.commaGroup()) {
      // US-style money: commas group, the period stays the decimal marker.
      const negative = value < 0;
      const text = String(Math.abs(value));
      const [whole, fraction = ''] = text.split('.');
      const shown = `${groupCommas(whole)}${fraction ? '.' + fraction : ''}`;
      this.el.nativeElement.value = negative ? `-${shown}` : shown;
      return;
    }
    if (this.fractionLength() > 0) {
      // A currency amount keeps every digit the user typed: the comma is a
      // decimal separator, not a fixed two-place rate, so "7,693242343"
      // redraws as itself (grouped whole part, full fraction).
      const text = String(Math.abs(value));
      const [whole, fraction = ''] = text.split('.');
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

/** US grouping: 78929030 -> "78,929,030". */
export function groupCommas(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
