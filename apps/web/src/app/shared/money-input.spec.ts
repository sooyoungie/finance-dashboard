import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MoneyInput, groupDigits } from './money-input';

describe('groupDigits', () => {
  it('groups with periods in Indonesian style', () => {
    expect(groupDigits('0')).toBe('0');
    expect(groupDigits('100')).toBe('100');
    expect(groupDigits('1000')).toBe('1.000');
    expect(groupDigits('100000')).toBe('100.000');
    expect(groupDigits('1000000')).toBe('1.000.000');
  });
});

@Component({
  template: `
    <input fdMoney name="amount" [(ngModel)]="amount" />
    <input fdMoney [decimals]="2" name="rate" [(ngModel)]="rate" />
  `,
  imports: [FormsModule, MoneyInput],
})
class Host {
  amount: number | null = null;
  rate: number | null = null;
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const els = fixture.nativeElement.querySelectorAll('input');
  return { fixture, amountEl: els[0] as HTMLInputElement, rateEl: els[1] as HTMLInputElement };
}

describe('MoneyInput', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('shows 100000 as 100.000 while typing', () => {
    const { fixture, amountEl } = setup();
    amountEl.value = '100000';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(amountEl.value).toBe('100.000');
    expect(fixture.componentInstance.amount).toBe(100000);
  });

  it('shows 1000000 as 1.000.000', () => {
    const { fixture, amountEl } = setup();
    amountEl.value = '1000000';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(amountEl.value).toBe('1.000.000');
    expect(fixture.componentInstance.amount).toBe(1000000);
  });

  it('keeps dots out of the stored number', () => {
    const { fixture, amountEl } = setup();
    amountEl.value = '1.000.000';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.amount).toBe(1000000);
  });

  it('clears to an empty model when emptied', () => {
    const { fixture, amountEl } = setup();
    amountEl.value = '50000';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    amountEl.value = '';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(amountEl.value).toBe('');
    expect(fixture.componentInstance.amount).toBe(null);
  });

  it('ignores letters and stray symbols', () => {
    const { fixture, amountEl } = setup();
    amountEl.value = 'abc12x3.45';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(amountEl.value).toBe('12.345');
    expect(fixture.componentInstance.amount).toBe(12345);
  });

  it('round-trips an edited value through the model', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('input[name="amount"]') as HTMLInputElement;
    const dir = fixture.debugElement.query((d) => d.name === 'input').injector.get(MoneyInput);
    dir.writeValue(44400000);
    expect(el.value).toBe('44.400.000');
    dir.writeValue(null);
    expect(el.value).toBe('');
  });

  it('keeps two decimals on a rate field', () => {
    const { fixture, rateEl } = setup();
    rateEl.value = '15875.5';
    rateEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(rateEl.value).toBe('15.875,5');
    expect(fixture.componentInstance.rate).toBe(15875.5);
  });

  it('pads a leading dot into a fraction on a rate field', () => {
    const { fixture, rateEl } = setup();
    rateEl.value = ',5';
    rateEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(rateEl.value).toBe('0,5');
    expect(fixture.componentInstance.rate).toBe(0.5);
  });

  it('keeps an IDR field free of fractions', () => {
    const { fixture, amountEl } = setup();
    amountEl.value = '12.5';
    amountEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(amountEl.value).toBe('125');
    expect(fixture.componentInstance.amount).toBe(125);
  });

  it('writes back a decimal value with grouping on a rate field', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.detectChanges();
    const rateEl = fixture.nativeElement.querySelector('input[name="rate"]') as HTMLInputElement;
    const dir = fixture.debugElement
      .queryAll((d) => d.name === 'input')[1]
      .injector.get(MoneyInput);
    dir.writeValue(15875.5);
    expect(rateEl.value).toBe('15.875,50');
  });

  it('offers a numeric pad and no number spinner', () => {
    const { amountEl } = setup();
    expect(amountEl.getAttribute('inputmode')).toBe('numeric');
    expect(amountEl.getAttribute('type')).toBeNull();
  });
});
