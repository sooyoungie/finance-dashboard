import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Transactions } from './transactions';

const API = 'http://localhost:3000/api/v1/transactions';

function transaction(over: Record<string, unknown> = {}) {
  return {
    id: 't1',
    type: 'expense',
    amountMinor: 65_000,
    occurredOn: '2026-12-31',
    note: 'Lunch',
    accountId: 'a1',
    account: { id: 'a1', name: 'BCA' },
    categoryId: 'c1',
    category: { id: 'c1', name: 'Food', color: '#4caf50' },
    ...over,
  };
}

describe('Transactions ledger URL filters', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    localStorage.removeItem('fd.onboarding');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [Transactions],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  function flushBase() {
    http.expectOne(r=>r.url.endsWith('/reports/by-category')).flush([]);
    http.match((r) => r.url.includes('/accounts')).forEach((r) => r.flush([]));
    http.match((r) => r.url.includes('/categories')).forEach((r) => r.flush([]));
    http.match((r) => r.url.includes('/attachments')).forEach((r) => r.flush([]));
    http.match((r) => r.url.includes('/goals')).forEach((r) => r.flush([]));
  }

  function flushList(items: unknown[] = []) {
    http.match((r) => r.url.includes(API) && !r.url.includes('/export')).forEach((r) =>
      r.flush({ items, total: items.length, page: 1, limit: 20 }),
    );
  }

  it('reads categoryId and accountId from the URL and sends them to the API', async () => {
    await router.navigate([], { queryParams: { categoryId: 'c1', accountId: 'a1' } });
    const fixture = TestBed.createComponent(Transactions);
    fixture.detectChanges();
    flushBase();
    const list = http.match((r) => r.url.includes(API) && !r.url.includes('/export'));
    expect(list.length).toBe(1);
    expect(list[0].request.urlWithParams).toContain('categoryId=c1');
    expect(list[0].request.urlWithParams).toContain('accountId=a1');
    list[0].flush({ items: [transaction()], total: 1, page: 1, limit: 20 });
    await new Promise((resolve) => setTimeout(resolve));
    http.match((r) => r.url.includes('/attachments')).forEach((r) => r.flush([]));
  });

  it('writes changed filters back into the URL', async () => {
    const fixture = TestBed.createComponent(Transactions);
    fixture.detectChanges();
    flushBase();
    flushList();
    const component = fixture.componentInstance;
    component.filters.categoryId = 'c2';
    component.filters.accountId = 'a2';
    component.applyFilters();
    await new Promise((resolve) => setTimeout(resolve));
    expect(router.url).toContain('categoryId=c2');
    expect(router.url).toContain('accountId=a2');
    flushList();
  });
});
