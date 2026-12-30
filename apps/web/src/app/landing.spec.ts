import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { AuthService } from './core/auth/auth.service';
import { authInterceptor } from './core/auth/auth.interceptor';
import { Landing } from './features/landing/landing';

const tick = () => new Promise<void>((r) => setTimeout(r));

/** Flushes a failed refresh/profile call after letting the router issue it. */
async function failNext(
  http: HttpTestingController,
  path: string,
  status: number | null,
): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const matches = http.match((r) => r.url.endsWith(path));
    if (matches.length) {
      for (const m of matches) {
        if (status === null) {
          m.error(new ProgressEvent('error'));
        } else {
          m.flush(null, { status, statusText: 'err' } as never);
        }
      }
      return;
    }
    await tick();
  }
  throw new Error('no request for ' + path);
}

describe('Public landing and session restore', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('shows the landing page at / to a first-time visitor (refresh 401)', async () => {
    const harness = await RouterTestingHarness.create();
    const nav = harness.navigateByUrl('/', Landing);
    await failNext(http, '/auth/refresh', 401);
    await nav;
    expect(harness.routeNativeElement?.querySelector('main h1')).toBeTruthy();
    expect(TestBed.inject(AuthService).restoreFailed()).toBe(false);
  });

  it('shows the landing page at / when the API is unreachable (network error)', async () => {
    const harness = await RouterTestingHarness.create();
    const nav = harness.navigateByUrl('/', Landing);
    await failNext(http, '/auth/refresh', null);
    await nav;
    expect(TestBed.inject(AuthService).restoreFailed()).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')).toBeTruthy();
  });

  it('shows the landing page at / when the refresh endpoint returns 503', async () => {
    const harness = await RouterTestingHarness.create();
    const nav = harness.navigateByUrl('/', Landing);
    await failNext(http, '/auth/refresh', 503);
    await nav;
    expect(harness.routeNativeElement?.querySelector('main h1')).toBeTruthy();
  });

  it('mounts the app root with a retry bar over the landing page during an outage', async () => {
    const harness = await RouterTestingHarness.create();
    const nav = harness.navigateByUrl('/', Landing);
    await failNext(http, '/auth/refresh', 503);
    await nav;

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.offline-bar')).toBeTruthy();
    expect(el.querySelector('app-boot-screen')).toBeNull();
  });

  it('keeps a failed profile check as an outage when refresh then fails with 503', async () => {
    sessionStorage.setItem('fd.accessToken', 'stale');
    const harness = await RouterTestingHarness.create();
    const nav = harness.navigateByUrl('/', Landing);
    await failNext(http, '/auth/me', 401);
    await failNext(http, '/auth/refresh', 503);
    await nav;
    expect(TestBed.inject(AuthService).restoreFailed()).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')).toBeTruthy();
  });

  it('still sends a protected child URL to login for a guest', async () => {
    const harness = await RouterTestingHarness.create();
    const nav = harness.navigateByUrl('/transactions');
    await failNext(http, '/auth/refresh', 401);
    await nav;
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
