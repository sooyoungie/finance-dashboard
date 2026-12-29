import { HttpRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Dashboard } from './dashboard';

const SUMMARY = { incomeMinor: 0, expenseMinor: 0, netMinor: 0 };

// ngx-echarts measures its container on init; jsdom ships no ResizeObserver.
if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
}

const ACCOUNT = {
  id: 'a1',
  name: 'GoPay',
  balanceMinor: 150000,
  currency: 'IDR',
  logoKey: null,
};

const SUBSCRIPTION = {
  id: 's1',
  name: 'Netflix',
  amountMinor: 186000,
  currency: 'IDR',
  accountId: 'a1',
  accountName: 'GoPay',
  categoryId: 'c1',
  categoryName: 'Entertainment',
  frequency: 'monthly',
  interval: 1,
  nextPaymentOn: new Date().toISOString().slice(0, 10),
  reminderDays: 3,
  isActive: true,
  notes: null,
  daysUntil: 0,
  overdue: false,
  dueSoon: true,
  monthlyEquivalentMinor: 186000,
};

const CATEGORY_TOTAL = {
  categoryId: 'c1',
  categoryName: 'Entertainment',
  color: '#7c5cff',
  totalMinor: 186000,
};

function setup() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const component = fixture.componentInstance;
  /** Answers every pending request: an empty list, or a failure for one URL. */
  const flushAll = (failUrl?: string) => {
    http
      .match(() => true)
      .forEach((r) => {
        if (failUrl && (r.request as HttpRequest<unknown>).url.includes(failUrl)) {
          r.flush(null, { status: 500, statusText: 'Server Error' });
        } else if ((r.request as HttpRequest<unknown>).url.includes('/reports/summary')) {
          r.flush(SUMMARY);
        } else if ((r.request as HttpRequest<unknown>).url.includes('/reports/insights')) {
          r.flush({ monthOverMonth: { expenseChangePct: null, incomeChangePct: null } });
        } else if ((r.request as HttpRequest<unknown>).url.includes('/reports/by-category')) {
          r.flush([CATEGORY_TOTAL]);
        } else {
          r.flush([]);
        }
      });
    fixture.detectChanges();
  };
  return {
    fixture,
    http,
    component,
    flushAll,
    el: fixture.nativeElement as HTMLElement,
  };
}

describe('Dashboard', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('requests the local calendar month, so a month-end stays inside its month', () => {
    const { http, flushAll } = setup();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const first = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const lastDay = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(last.getDate())}`;
    const ranges = http
      .match((r) => r.url.includes('/reports/summary'))
      .map((r) => r.request.urlWithParams);
    // The load issues one summary request; flushAll clears the rest.
    flushAll();
    expect(ranges.length).toBe(1);
    expect(ranges[0]).toContain(`from=${first}`);
    expect(ranges[0]).toContain(`to=${lastDay}`);
    expect(ranges[0]).not.toMatch(/to=\d{4}-\d{2}-01/);
  });

  it('keeps one loading flag per request and clears only that flag', () => {
    const { component, http, flushAll } = setup();
    expect(Object.keys(component.loading()).length).toBe(10);
    expect(Object.values(component.loading()).every(Boolean)).toBe(true);

    http.match((r) => r.url.includes('/reports/summary')).forEach((r) => r.flush(SUMMARY));
    expect(component.loading().summary).toBe(false);
    expect(component.loading().accounts).toBe(true);

    flushAll();
    expect(component.loading().accounts).toBe(false);
    expect(component.booting()).toBe(false);
  });

  it('says "Checking what needs you" until every source has answered', () => {
    const { component, flushAll } = setup();
    expect(component.attentionSubtitle()).toBe('Checking what needs you');
    flushAll();
    expect(component.attentionSubtitle()).toBe('Nothing needs you right now');
  });

  it('gives a lower bound when a source failed', () => {
    const { component, flushAll } = setup();
    flushAll('/budgets');
    expect(component.failed.budgets).toBe(true);
    expect(component.attentionSubtitle()).toBe('Could not check everything');
  });

  it('distinguishes no accounts from a zero balance', () => {
    const { flushAll, el } = setup();
    flushAll();
    expect(el.querySelector('.answer')?.textContent).toContain('Your starting balance');
    expect(el.querySelector('.answer')?.textContent).not.toContain('Rp');
    expect(el.querySelector('a[href="/accounts?add=1"]')).toBeTruthy();
  });

  it('shows a confirmed zero balance once with a direct activity link', () => {
    const { http, flushAll, el } = setup();
    http
      .match((r) => r.url.includes('/accounts'))
      .forEach((r) => r.flush([{ ...ACCOUNT, balanceMinor: 0 }]));
    flushAll();
    expect(el.querySelector('.answer-value')?.textContent).toMatch(/Rp\s*0/);
    expect(el.querySelector('.account-line')).toBeNull();
    expect(el.querySelector('.answer a')?.getAttribute('href')).toBe('/transactions?accountId=a1');
  });

  it('previews the first three accounts and links the rest to /accounts', () => {
    const { component, http, flushAll, el } = setup();
    http
      .match((r) => r.url.includes('/accounts'))
      .forEach((r) =>
        r.flush([
          ACCOUNT,
          { ...ACCOUNT, id: 'a2' },
          { ...ACCOUNT, id: 'a3' },
          { ...ACCOUNT, id: 'a4' },
        ]),
      );
    flushAll();
    expect(component.previewAccounts().length).toBe(3);
    expect(component.hiddenAccountCount()).toBe(1);
    const more = el.querySelector('a.account-more');
    expect(more?.getAttribute('href')).toContain('/accounts');
    expect(more?.textContent).toContain('1 more account');
  });

  it('shows every account in the preview when there are three or fewer', () => {
    const { component, http, flushAll } = setup();
    http
      .match((r) => r.url.includes('/accounts'))
      .forEach((r) => r.flush([ACCOUNT, { ...ACCOUNT, id: 'a2' }]));
    flushAll();
    expect(component.previewAccounts().length).toBe(2);
    expect(component.hiddenAccountCount()).toBe(0);
  });

  it('lists only subscriptions due in the next 7 days, soonest first', () => {
    const { component, http, flushAll } = setup();
    http
      .match((r) => r.url.includes('/subscriptions'))
      .forEach((r) =>
        r.flush([
          { ...SUBSCRIPTION, id: 's2', name: 'Later', daysUntil: 7, nextPaymentOn: '2027-01-05' },
          { ...SUBSCRIPTION, nextPaymentOn: '2026-12-29' },
          { ...SUBSCRIPTION, id: 's5', isActive: false },
          { ...SUBSCRIPTION, id: 's3', name: 'Past', daysUntil: -2 },
          { ...SUBSCRIPTION, id: 's4', name: 'Far', daysUntil: 9 },
        ]),
      );
    flushAll();
    expect(component.agenda().map((s: { id: string }) => s.id)).toEqual(['s1', 's2']);
    component.billDay.set('2027-01-05');
    expect(component.visibleBills().map((s) => s.id)).toEqual(['s2']);
    component.billDay.set('');
    expect(component.visibleBills().length).toBe(2);
  });

  it('keeps the category ring hidden until two categories have spending', () => {
    const { component, http, flushAll, el } = setup();
    http
      .match((r) => r.url.includes('/reports/by-category'))
      .forEach((r) => r.flush([CATEGORY_TOTAL]));
    flushAll();
    expect(component.spendCategories().length).toBe(1);
    expect(el.querySelector('.ring')).toBeNull();
    expect(el.textContent).toContain('The ring appears once two categories have spending.');
  });

  it('links a category row to the ledger filtered by that category', () => {
    const { el, http, flushAll } = setup();
    http
      .match((r) => r.url.includes('/reports/by-category'))
      .forEach((r) =>
        r.flush([CATEGORY_TOTAL, { ...CATEGORY_TOTAL, categoryId: 'c2', categoryName: 'Food' }]),
      );
    flushAll();
    const rows = el.querySelectorAll('.cat-rows a');
    expect(rows.length).toBe(2);
    expect(rows[0]?.getAttribute('href')).toContain('/transactions');
    const link = new URL(rows[0]!.getAttribute('href')!, 'https://example.invalid');
    expect(link.searchParams.get('categoryId')).toBe('c1');
    expect(link.searchParams.get('type')).toBe('expense');
    expect(link.searchParams.get('from')).toMatch(/-01$/);
    expect(link.searchParams.get('to')).toMatch(/-(28|29|30|31)$/);
  });

  it('keeps one recent expense above setup without monthly totals or a duplicate spending panel', () => {
    const { http, flushAll, el, component } = setup();
    component.onboarding.reset();
    http.expectOne((r) => r.url.endsWith('/accounts')).flush([ACCOUNT]);
    http
      .expectOne((r) => r.url.endsWith('/transactions'))
      .flush({
        items: [
          {
            id: 't1',
            type: 'expense',
            note: 'Lunch',
            account: ACCOUNT,
            accountId: 'a1',
            categoryId: 'c1',
            amountMinor: 65000,
            occurredOn: component.monthRange.to + 'T00:00:00.000Z',
          },
        ],
      });
    flushAll();
    expect(el.querySelector('.first-entry')?.textContent).toContain('Lunch');
    expect(el.querySelector('.flows, app-spending')).toBeNull();
    expect(el.querySelector('.first-entry .item')?.getAttribute('href')).not.toContain('T00');
    expect(el.querySelector('.first-entry + fd-setup-checklist')).toBeTruthy();
    expect(el.querySelector('.first-entry header a')?.getAttribute('href')).toContain(
      'categoryId=c1',
    );
  });

  it('shows exactly one agenda and the highest usage budget, including amounts over the limit', () => {
    const { http, flushAll, el } = setup();
    http.expectOne((r) => r.url.endsWith('/accounts')).flush([ACCOUNT, { ...ACCOUNT, id: 'a2' }]);
    http.expectOne((r) => r.url.endsWith('/subscriptions')).flush([SUBSCRIPTION]);
    http
      .expectOne((r) => r.url.endsWith('/budgets'))
      .flush([
        {
          id: 'b1',
          categoryName: 'Food',
          percentUsed: 120,
          remainingMinor: -20000,
          overLimit: true,
        },
        { id: 'b2', categoryName: 'Transport', percentUsed: 80 },
      ]);
    flushAll();
    expect(el.querySelectorAll('.bills-card').length).toBe(1);
    expect(el.querySelectorAll('.bank').length).toBe(2);
    expect(el.querySelector('.budget-card h2')?.textContent).toContain('Food');
    expect(el.querySelector('.budget-card')?.textContent).toMatch(/Rp\s*20.000 over/);
    expect(el.querySelector<HTMLElement>('.meter i')?.style.width).toBe('100%');
  });
});
