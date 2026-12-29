import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { Analytics } from './analytics';
import { environment } from '../../environments/environment';

describe('Analytics', () => {
  const realId = environment.gaMeasurementId;

  function make(): { analytics: Analytics; router: Router } {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'login', component: Empty }])],
    });
    return {
      analytics: TestBed.inject(Analytics),
      router: TestBed.inject(Router),
    };
}

@Component({ template: '' })
class Empty {}

  afterEach(() => {
    // The production environment file is shared by every test run; the spec
    // only mutates it through the build-time placeholder, so restore it.
    (environment as { gaMeasurementId: string | null }).gaMeasurementId = realId;
    delete window.gtag;
    delete window.dataLayer;
    document
      .querySelectorAll('script[src*="googletagmanager"]')
      .forEach((s) => s.remove());
  });

  it('does not load gtag or send events without a measurement ID', () => {
    (environment as { gaMeasurementId: string | null }).gaMeasurementId = null;
    const { analytics, router } = make();
    expect(window.gtag).toBeUndefined();
    void router.navigateByUrl('/');
    expect(window.gtag).toBeUndefined();
    analytics.event('login');
    expect(window.gtag).toBeUndefined();
  });

  it('loads gtag once and sends one page_view per navigation', async () => {
    (environment as { gaMeasurementId: string | null }).gaMeasurementId =
      'G-TEST12345';
    const { router } = make();
    const events: unknown[][] = [];
    await router.navigateByUrl('/');
    expect(window.gtag).toBeTypeOf('function');
    expect(
      document.querySelectorAll('script[src*="googletagmanager"]').length,
    ).toBe(1);

    window.gtag = (...args: unknown[]) => events.push(args);
    await router.navigateByUrl('/login');
    await router.navigateByUrl('/login');
    const pageViews = events.filter((e) => e[0] === 'event' && e[1] === 'page_view');
    expect(pageViews.length).toBe(1);
    expect(pageViews[0][2]).toMatchObject({ page_location: '/login' });

    // The script tag is appended only on the first navigation, never again.
    expect(
      document.querySelectorAll('script[src*="googletagmanager"]').length,
    ).toBe(1);
  });

  it('drops events sent before gtag has loaded', () => {
    (environment as { gaMeasurementId: string | null }).gaMeasurementId =
      'G-TEST12345';
    const { analytics } = make();
    const events: unknown[][] = [];
    window.gtag = (...args: unknown[]) => events.push(args);
    // `loaded` is only true after the first navigation triggers the loader, so
    // this call must be dropped rather than pushed onto the caller's gtag.
    analytics.event('sign_up');
    expect(events.length).toBe(0);
  });
});
