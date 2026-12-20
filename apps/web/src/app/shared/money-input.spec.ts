import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MoneyInput, groupDigits, groupCommas } from './money-input';

describe('groupDigits', () => {
  it('groups with periods in Indonesian style', () => {
    expect(groupDigits('0')).toBe('0');
    expect(groupDigits('100')).toBe('100');
    expect(groupDigits('1000')).toBe('1.000');
    expect(groupDigits('100000')).toBe('100.000');
    expect(groupDigits('1000000')).toBe('1.000.000');
  });
});

describe('groupCommas', () => {
  it('groups with commas in US style', () => {
    expect(groupCommas('0')).toBe('0');
    expect(groupCommas('100')).toBe('100');
    expect(groupCommas('1000')).toBe('1,000');
    expect(groupCommas('78929030')).toBe('78,929,030');
  });
});

@Component({
  template: `
    <input fdMoney name="amount" [(ngModel)]="amount" />
    <input fdMoney [decimals]="2" name="rate" [(ngModel)]="rate" />
    <input fdMoney [plain]="true" name="units" [(ngModel)]="units" />
    <input fdMoney [commaGroup]="true" name="convert" [(ngModel)]="convert" />
  `,
  imports: [FormsModule, MoneyInput],
})
class Host {
  amount: number | null = null;
  rate: number | null = null;
  units: number | null = null;
  convert: number | null = null;
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el = fixture.nativeElement;
  return {
    fixture,
    amountEl: el.querySelector('input[name="amount"]') as HTMLInputElement,
    rateEl: el.querySelector('input[name="rate"]') as HTMLInputElement,
    unitsEl: el.querySelector('input[name="units"]') as HTMLInputElement,
    convertEl: el.querySelector('input[name="convert"]') as HTMLInputElement,
  };
}

function type(el: HTMLInputElement, text: string, fixture: any) {
  el.value = text;
  el.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

describe('MoneyInput', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('shows 100000 as 100.000 while typing', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '100000', fixture);
    expect(amountEl.value).toBe('100.000');
    expect(fixture.componentInstance.amount).toBe(100000);
  });

  it('shows 1000000 as 1.000.000', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '1000000', fixture);
    expect(amountEl.value).toBe('1.000.000');
    expect(fixture.componentInstance.amount).toBe(1000000);
  });

  it('keeps dots out of the stored number', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '1.000.000', fixture);
    expect(fixture.componentInstance.amount).toBe(1000000);
  });

  it('drops leading zeros instead of showing 000.786.867.876', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '000786867876', fixture);
    expect(amountEl.value).toBe('786.867.876');
    expect(fixture.componentInstance.amount).toBe(786867876);
  });

  it('shows a single zero as 0', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '0', fixture);
    expect(amountEl.value).toBe('0');
    expect(fixture.componentInstance.amount).toBe(0);
  });

  it('clears to an empty model when emptied', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '50000', fixture);
    type(amountEl, '', fixture);
    expect(amountEl.value).toBe('');
    expect(fixture.componentInstance.amount).toBe(null);
  });

  it('ignores letters and stray symbols', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, 'abc12x3.45', fixture);
    expect(amountEl.value).toBe('12.345');
    expect(fixture.componentInstance.amount).toBe(12345);
  });

  it('round-trips an edited value through the model', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.amount = 44400000;
    await fixture.whenStable();
    fixture.detectChanges();
    const amountEl = fixture.nativeElement.querySelector('input[name="amount"]') as HTMLInputElement;
    expect(amountEl.value).toBe('44.400.000');
    const dir = fixture.debugElement
      .query((d) => d.name === 'input')
      .injector.get(MoneyInput);
    dir.writeValue(null);
    expect(amountEl.value).toBe('');
  });

  it('keeps every typed fraction digit on a rate field', () => {
    const { fixture, rateEl } = setup();
    type(rateEl, '15875.5', fixture);
    expect(rateEl.value).toBe('15.875,5');
    expect(fixture.componentInstance.rate).toBe(15875.5);
  });

  it('keeps a long comma fraction through blur instead of rounding to 7,69', () => {
    const { fixture, rateEl } = setup();
    type(rateEl, '7.693242343', fixture);
    expect(rateEl.value).toBe('7,693242343');
    rateEl.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(rateEl.value).toBe('7,693242343');
    expect(fixture.componentInstance.rate).toBe(7.693242343);
  });

  it('grows the whole part past one digit with a fraction attached', () => {
    const { fixture, rateEl } = setup();
    type(rateEl, '15875.50', fixture);
    expect(rateEl.value).toBe('15.875,50');
    expect(fixture.componentInstance.rate).toBe(15875.5);
  });

  it('does not cap the fraction at two digits while typing', () => {
    const { fixture, rateEl } = setup();
    type(rateEl, '1.2345', fixture);
    expect(rateEl.value).toBe('1,2345');
    expect(fixture.componentInstance.rate).toBe(1.2345);
  });

  it('rounds nothing on blur: the field redraws the full value', () => {
    const { fixture, rateEl } = setup();
    type(rateEl, '1.2345', fixture);
    rateEl.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(rateEl.value).toBe('1,2345');
    expect(fixture.componentInstance.rate).toBe(1.2345);
  });

  it('pads a leading comma into a fraction on a rate field', () => {
    const { fixture, rateEl } = setup();
    type(rateEl, ',5', fixture);
    expect(rateEl.value).toBe('0,5');
    expect(fixture.componentInstance.rate).toBe(0.5);
  });

  it('keeps an IDR field free of fractions', () => {
    const { fixture, amountEl } = setup();
    type(amountEl, '12.5', fixture);
    expect(amountEl.value).toBe('125');
    expect(fixture.componentInstance.amount).toBe(125);
  });

  it('writes back a decimal value with grouping on a rate field', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.rate = 15875.5;
    await fixture.whenStable();
    fixture.detectChanges();
    const rateEl = fixture.nativeElement.querySelector('input[name="rate"]') as HTMLInputElement;
    expect(rateEl.value).toBe('15.875,5');
  });

  it('keeps units ungrouped with a period decimal', () => {
    const { fixture, unitsEl } = setup();
    type(unitsEl, '1500.25', fixture);
    expect(unitsEl.value).toBe('1500.25');
    expect(fixture.componentInstance.units).toBe(1500.25);
  });

  it('does not group large unit counts', () => {
    const { fixture, unitsEl } = setup();
    type(unitsEl, '123456.789', fixture);
    expect(unitsEl.value).toBe('123456.789');
    expect(fixture.componentInstance.units).toBe(123456.789);
  });

  it('trims leading zeros on units too', () => {
    const { fixture, unitsEl } = setup();
    type(unitsEl, '007.5', fixture);
    expect(unitsEl.value).toBe('7.5');
    expect(fixture.componentInstance.units).toBe(7.5);
  });

  it('writes back a units value exactly as stored', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.units = 1500.25;
    await fixture.whenStable();
    fixture.detectChanges();
    const unitsEl = fixture.nativeElement.querySelector('input[name="units"]') as HTMLInputElement;
    expect(unitsEl.value).toBe('1500.25');
  });

  it('groups a converter amount with commas while typing', () => {
    const { fixture, convertEl } = setup();
    type(convertEl, '78929030', fixture);
    expect(convertEl.value).toBe('78,929,030');
    expect(fixture.componentInstance.convert).toBe(78929030);
  });

  it('keeps a converter amount grouped on blur', () => {
    const { fixture, convertEl } = setup();
    type(convertEl, '78929030', fixture);
    convertEl.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(convertEl.value).toBe('78,929,030');
    expect(fixture.componentInstance.convert).toBe(78929030);
  });

  it('reads a typed comma as a thousands separator, not a decimal', () => {
    const { fixture, convertEl } = setup();
    type(convertEl, '7,8929030', fixture);
    expect(convertEl.value).toBe('78,929,030');
    expect(fixture.componentInstance.convert).toBe(78929030);
  });

  it('keeps a period decimal on a converter amount', () => {
    const { fixture, convertEl } = setup();
    type(convertEl, '30000.5', fixture);
    expect(convertEl.value).toBe('30,000.5');
    expect(fixture.componentInstance.convert).toBe(30000.5);
  });

  it('shows a whole converter amount without a trailing period', () => {
    const { fixture, convertEl } = setup();
    type(convertEl, '30000', fixture);
    expect(convertEl.value).toBe('30,000');
    expect(fixture.componentInstance.convert).toBe(30000);
    convertEl.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(convertEl.value).toBe('30,000');
    expect(fixture.componentInstance.convert).toBe(30000);
  });

  it('writes back a converter value grouped with commas', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.convert = 78929030;
    await fixture.whenStable();
    fixture.detectChanges();
    const convertEl = fixture.nativeElement.querySelector('input[name="convert"]') as HTMLInputElement;
    expect(convertEl.value).toBe('78,929,030');
  });

  it('offers a numeric pad and no number spinner', () => {
    const { amountEl, rateEl, unitsEl } = setup();
    expect(amountEl.getAttribute('inputmode')).toBe('numeric');
    expect(amountEl.getAttribute('type')).toBeNull();
    // The rate input carries [decimals]=2, the units input is plain with a
    // period decimal; both get a decimal pad.
    const rate = setup();
    expect(rate.rateEl.getAttribute('inputmode')).toBe('decimal');
    const plain = setup();
    expect(plain.unitsEl.getAttribute('inputmode')).toBe('numeric');
  });
});
