import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BillCalendar } from './bill-calendar';

describe('Bill calendar', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BillCalendar);
    fixture.componentInstance.month.set(new Date(2026, 11, 1));
    fixture.componentRef.setInput('bills', [
      { id: 'a', name: 'Music', nextPaymentOn: '2026-12-31', isActive: true },
      { id: 'b', name: 'Cloud', nextPaymentOn: '2026-12-31', isActive: true },
      { id: 'c', name: 'Paused', nextPaymentOn: '2026-12-31', isActive: false },
      { id: 'd', name: 'Rent', nextPaymentOn: '2027-01-01', isActive: true },
      { id: 'e', name: 'Streaming', nextPaymentOn: '2026-12-02', isActive: true },
    ]);
    fixture.detectChanges();
    return fixture;
  }

  it('filters to all active charges on a date and resets on a second click', () => {
    const fixture = setup();
    const calendar = fixture.componentInstance;
    const date = fixture.nativeElement.querySelector('button[aria-label^="2026-12-31"]');
    expect(calendar.visible().length).toBe(3);
    date.click();
    expect(calendar.visible().map((s) => s.name)).toEqual(['Music', 'Cloud']);
    date.click();
    expect(calendar.visible().length).toBe(3);
  });

  it('clears the previous filter across a year boundary and supports leap day', () => {
    const calendar = setup().componentInstance;
    calendar.selected.set('2026-12-31');
    calendar.move(1);
    expect(calendar.days()[0].key).toBe('2027-01-01');
    expect(calendar.firstColumn()).toBe(5);
    expect(calendar.visible().map((s) => s.name)).toEqual(['Rent']);
    calendar.month.set(new Date(2028, 1, 1));
    expect(calendar.days().at(-1)?.key).toBe('2028-02-29');
  });
});
