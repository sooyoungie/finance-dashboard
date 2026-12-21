import { TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { AuthService } from './auth/auth.service';
import { ThemeService } from './theme/theme.service';
import { ThemeSync } from './theme-sync';

describe('ThemeSync', () => {
  let auth: AuthService;
  let theme: ThemeService;
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.removeItem('fd.accessToken');
    localStorage.removeItem('fd-theme');
    localStorage.removeItem('fd.onboarding');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    theme = TestBed.inject(ThemeService);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ThemeSync);
  });

  afterEach(() => {
    auth.user.set(null);
    auth.accessToken.set(null);
    http.verify();
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.classList.remove('dark');
  });

  function signIn(id = 'user-1') {
    auth.user.set({
      id,
      email: 'demo@example.com',
      displayName: 'Demo',
      baseCurrency: 'IDR',
      timezone: 'Asia/Jakarta',
    });
  }

  /** Effects and the promise chain settle on the task queue. */
  function settle(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function expectGet(theme: string) {
    const req = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'GET' && r.url.includes('/users/me'),
    );
    req.flush({
      displayName: 'Demo',
      email: 'demo@example.com',
      theme,
    });
  }

  it('applies the account theme after sign-in', async () => {
    signIn();
    await settle();
    expectGet('dark');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(theme.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('pulls once per user, not on every user signal flip', async () => {
    signIn();
    await settle();
    expectGet('light');
    await settle();
    auth.user.set({ ...auth.user()! });
    await settle();
    http.expectNone(
      (r: HttpRequest<unknown>) =>
        r.method === 'GET' && r.url.includes('/users/me'),
    );
  });

  it('pulls again for a different user', async () => {
    signIn('user-1');
    await settle();
    expectGet('light');
    await settle();
    auth.user.set(null);
    await settle();
    signIn('user-2');
    await settle();
    expectGet('dark');
    await settle();
    expect(theme.theme()).toBe('dark');
  });

  it('keeps the local theme when the account cannot be reached', async () => {
    theme.set('dark');
    signIn();
    await settle();
    const req = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'GET' && r.url.includes('/users/me'),
    );
    req.flush('offline', { status: 0, statusText: 'Network error' });
    await settle();
    expect(theme.theme()).toBe('dark');
  });

  it('does not call the API while signed out', () => {
    theme.set('dark');
    http.expectNone((r: HttpRequest<unknown>) => true);
    expect(theme.theme()).toBe('dark');
  });
});
