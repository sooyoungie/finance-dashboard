import { Component } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { OnboardingSync } from './core/onboarding-sync';
import { ThemeSync } from './core/theme-sync';

@Component({ template: '<main id="private">Private shell</main>' })
class PrivateShell {}

// Exercise the real app outlet, matcher, guards and interceptor without fetching user data.
describe('Session-aware entry', () => {
  let http: HttpTestingController;
  let router: Router;
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  const key = 'fd.accessToken';
  const user = { id: 'fixture', displayName: 'Test', baseCurrency: 'IDR' };

  beforeEach(() => {
    sessionStorage.removeItem(key);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(
          routes.map((route) =>
            route.children ? { ...route, loadComponent: async () => PrivateShell } : route,
          ),
        ),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: OnboardingSync, useValue: {} },
        { provide: ThemeSync, useValue: {} },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
    sessionStorage.removeItem(key);
  });

  async function request(path: string) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    return http.expectOne((req) => req.url.endsWith('/auth/' + path));
  }

  it('keeps the receipt interactive when the outage bar is dismissed', async () => {
    const nav = router.navigateByUrl('/?source=test#example');
    (await request('refresh')).error(new ProgressEvent('error'));
    await nav;
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.offline-dismiss')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.offline-bar, app-boot-screen, #private')).toBeNull();
    el.querySelector<HTMLButtonElement>('#add')!.click();
    fixture.detectChanges();
    expect(el.querySelector('#wallet')?.textContent).toContain('965.000');
    expect(el.querySelector('#food')?.textContent).toContain('1.215.000');
  });

  it('keeps landing navigation local during an outage, including direct fragments', async () => {
    const nav = router.navigateByUrl('/?source=test#example');
    (await request('refresh')).error(new ProgressEvent('error'));
    await nav;
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('example');
    expect(el.querySelector('#links a')?.getAttribute('href')).toBe('/?source=test#example');
    await router.navigateByUrl('/?source=test#faq');
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('faq');
    expect(el.querySelector('.offline-bar')).toBeTruthy();
    expect(el.querySelector('app-boot-screen')).toBeNull();
  });

  for (const path of ['login', 'register']) {
    it('never hides /' + path + ' behind an outage overlay', async () => {
      const nav = router.navigateByUrl('/');
      (await request('refresh')).flush(null, { status: 503, statusText: 'Unavailable' });
      await nav;
      fixture.detectChanges();
      expect(el.querySelector('.offline-bar')).toBeTruthy();
      await router.navigateByUrl('/' + path);
      fixture.detectChanges();
      expect(el.querySelector('form')).toBeTruthy();
      expect(el.querySelector('.offline-bar, app-boot-screen, #private')).toBeNull();
    });
  }

  it('times out a stalled refresh and cancels it before rendering the landing page', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const nav = router.navigateByUrl('/');
    const pending = await request('refresh');
    fixture.detectChanges();
    expect(el.querySelector('app-boot-screen')).toBeTruthy();
    expect(el.querySelector('app-landing')).toBeNull();
    await vi.advanceTimersByTimeAsync(4001);
    await nav;
    fixture.detectChanges();
    expect(pending.cancelled).toBe(true);
    expect(el.querySelector('app-landing h1')).toBeTruthy();
    expect(el.querySelector('app-boot-screen, #private')).toBeNull();
    expect(el.querySelector('.offline-bar')).toBeTruthy();
  });

  it('does not strand the busy overlay when a newer navigation cancels restore', async () => {
    const nav = router.navigateByUrl('/');
    const pending = await request('refresh');
    await router.navigateByUrl('/login');
    expect(await nav).toBe(false);
    fixture.detectChanges();
    expect(pending.cancelled).toBe(true);
    expect(el.querySelector('app-boot-screen, .offline-bar')).toBeNull();
    expect(el.querySelector('form')).toBeTruthy();
  });

  it('blocks a protected deep link and retries the exact URL including filters', async () => {
    const url = '/transactions?q=Food&page=2';
    const nav = router.navigateByUrl(url);
    (await request('refresh')).error(new ProgressEvent('error'));
    expect(await nav).toBe(false);
    fixture.detectChanges();
    expect(el.querySelector('#private, app-landing, .offline-bar')).toBeNull();
    const retry = el.querySelector<HTMLButtonElement>('.boot-retry')!;
    const finished = firstValueFrom(router.events.pipe(filter((e) => e instanceof NavigationEnd)));
    retry.click();
    (await request('refresh')).flush({ accessToken: 'fixture' });
    http.expectOne((req) => req.url.endsWith('/auth/me')).flush(user);
    await finished;
    fixture.detectChanges();
    expect(router.url).toBe(url);
    expect(el.querySelector('#private')).toBeTruthy();
    expect(el.querySelector('app-boot-screen')).toBeNull();
  });

  it('restores a stale token once without flashing the public page', async () => {
    const auth = TestBed.inject(AuthService);
    auth.accessToken.set('old');
    const nav = router.navigateByUrl('/');
    (await request('me')).flush(null, { status: 401, statusText: 'Expired' });
    http.expectOne((req) => req.url.endsWith('/auth/refresh')).flush({ accessToken: 'new' });
    fixture.detectChanges();
    expect(el.querySelector('app-landing')).toBeNull();
    const profile = http.expectOne((req) => req.url.endsWith('/auth/me'));
    expect(profile.request.headers.get('Authorization')).toBe('Bearer new');
    profile.flush(user);
    await nav;
    fixture.detectChanges();
    expect(el.querySelector('#private')).toBeTruthy();
    expect(el.querySelector('app-landing, app-boot-screen, .offline-bar')).toBeNull();
  });

  it('enters the private shell with a valid tab token and no refresh', async () => {
    TestBed.inject(AuthService).accessToken.set('fixture');
    const nav = router.navigateByUrl('/');
    const profile = await request('me');
    fixture.detectChanges();
    expect(el.querySelector('app-landing')).toBeNull();
    profile.flush(user);
    await nav;
    fixture.detectChanges();
    expect(el.querySelector('#private')).toBeTruthy();
    expect(el.querySelector('.offline-bar')).toBeNull();
  });

  it('shares one in-flight refresh and profile between concurrent callers', async () => {
    const auth = TestBed.inject(AuthService);
    const a = firstValueFrom(auth.checkSession());
    const b = firstValueFrom(auth.checkSession());
    (await request('refresh')).flush({ accessToken: 'fixture' });
    http.expectOne((r) => r.url.endsWith('/auth/me')).flush(user);
    expect((await a).kind).toBe('in');
    expect((await b).kind).toBe('in');
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(el.querySelector('#private')).toBeTruthy();
  });

  for (const failure of ['forbidden profile', 'expired refresh', 'expired retry']) {
    it('renders a guest page without a redirect on ' + failure, async () => {
      const auth = TestBed.inject(AuthService);
      auth.accessToken.set('old');
      const nav = router.navigateByUrl('/');
      const profile = await request('me');
      profile.flush(null, {
        status: failure === 'forbidden profile' ? 403 : 401,
        statusText: 'Rejected',
      });
      if (failure !== 'forbidden profile') {
        const refresh = http.expectOne((r) => r.url.endsWith('/auth/refresh'));
        if (failure === 'expired refresh')
          refresh.flush(null, { status: 401, statusText: 'Expired' });
        else {
          refresh.flush({ accessToken: 'new' });
          http
            .expectOne((r) => r.url.endsWith('/auth/me'))
            .flush(null, { status: 401, statusText: 'Rejected' });
        }
      }
      await nav;
      fixture.detectChanges();
      expect(auth.accessToken()).toBeNull();
      expect(el.querySelector('app-landing h1')).toBeTruthy();
      expect(el.querySelector('#private, .offline-bar, app-boot-screen')).toBeNull();
      expect(router.url).toBe('/');
    });
  }

  for (const status of [0, 429, 500, 503]) {
    it('retains the tab token when refresh after a 401 fails with status ' + status, async () => {
      const auth = TestBed.inject(AuthService);
      auth.accessToken.set('old');
      const nav = router.navigateByUrl('/');
      (await request('me')).flush(null, { status: 401, statusText: 'Expired' });
      const refresh = http.expectOne((r) => r.url.endsWith('/auth/refresh'));
      if (status === 0) refresh.error(new ProgressEvent('error'));
      else refresh.flush(null, { status, statusText: 'Unavailable' });
      await nav;
      fixture.detectChanges();
      expect(auth.accessToken()).toBe('old');
      expect(el.querySelector('app-landing h1')).toBeTruthy();
      expect(el.querySelector('.offline-bar')).toBeTruthy();
      expect(el.querySelector('#private, app-boot-screen')).toBeNull();
    });
  }
});
