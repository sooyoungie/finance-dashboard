import { HttpRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Dashboard } from './dashboard';

const SUMMARY = { incomeMinor: 0, expenseMinor: 0, netMinor: 0 };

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
    http.match(() => true).forEach((r) => {
      if (failUrl && (r.request as HttpRequest<unknown>).url.includes(failUrl)) {
        r.flush(null, { status: 500, statusText: 'Server Error' });
      } else if ((r.request as HttpRequest<unknown>).url.includes('/reports/summary')) {
        r.flush(SUMMARY);
      } else if ((r.request as HttpRequest<unknown>).url.includes('/reports/insights')) {
        r.flush({ monthOverMonth: { expenseChangePct: null, incomeChangePct: null } });
      } else {
        r.flush([]);
      }
    });
  };
  return { fixture, http, component, flushAll };
}

describe('Dashboard', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('keeps one loading flag per request and clears only that flag', () => {
    const { component, http, flushAll } = setup();
    expect(Object.keys(component.loading()).length).toBe(10);
    expect(Object.values(component.loading()).every(Boolean)).toBe(true);

    http
      .match((r) => r.url.includes('/reports/summary'))
      .forEach((r) => r.flush(SUMMARY));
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
});
