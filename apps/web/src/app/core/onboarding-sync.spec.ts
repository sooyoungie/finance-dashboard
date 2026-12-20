import { TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { AuthService } from './auth/auth.service';
import { Onboarding } from './onboarding';
import { OnboardingSync } from './onboarding-sync';

  describe('OnboardingSync', () => {
  let auth: AuthService;
  let onboarding: Onboarding;
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.removeItem('fd.accessToken');
    localStorage.removeItem('fd.onboarding');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    auth = TestBed.inject(AuthService);
    onboarding = TestBed.inject(Onboarding);
    http = TestBed.inject(HttpTestingController);
    // The sync is constructed inside the test via inject, after the store
    // and the auth service are ready.
    TestBed.inject(OnboardingSync);
  });

  afterEach(() => {
    auth.user.set(null);
    auth.accessToken.set(null);
    http.verify();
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

  function expectGet(body: object) {
    const req = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'GET' && r.url.includes('/onboarding'),
    );
    req.flush(body);
  }

  function expectPut(body: object) {
    const req = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    req.flush(body);
  }

  it('pulls the server state and merges it over the local copy', async () => {
    onboarding.markHint('accounts');
    signIn();
    await settle();
    expectGet({ dismissed: true, goal: 'save', hintsSeen: ['overview'] });
    await settle();
    await settle();
    expect(onboarding.state().dismissed).toBe(true);
    expect(onboarding.state().goal).toBe('save');
    expect(onboarding.state().hintsSeen).toEqual(['overview', 'accounts']);
    // A local dismissal the server did not have is stored back.
    const put = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put.request.body).toEqual({
      dismissed: true,
      goal: 'save',
      hintsSeen: ['overview', 'accounts'],
    });
    put.flush({
      dismissed: true,
      goal: 'save',
      hintsSeen: ['overview', 'accounts'],
    });
  });

  it('pushes a local dismissal to the server', async () => {
    signIn();
    await settle();
    expectGet({ dismissed: false, goal: null, hintsSeen: [] });
    await settle();
    onboarding.dismiss();
    await settle();
    const put = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put.request.body).toEqual({
      dismissed: true,
      goal: null,
      hintsSeen: [],
    });
    put.flush({ dismissed: true, goal: null, hintsSeen: [] });
  });

  it('a new account with an empty server row drops the previous account state', async () => {
    // The browser used to hold the last account's dismissal.
    onboarding.completeWelcome('save');
    onboarding.markHint('overview');
    signIn('user-new');
    await settle();
    expectGet({ dismissed: false, goal: null, hintsSeen: [] });
    await settle();
    await settle();
    expect(onboarding.state().dismissed).toBe(false);
    expect(onboarding.state().goal).toBeNull();
    expect(onboarding.state().hintsSeen).toEqual([]);
    // The reset itself is a local write, so the empty merge is stored back.
    const put = http.expectOne(
      (r: HttpRequest<unknown>) => r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put.request.body).toEqual({ dismissed: false, goal: null, hintsSeen: [] });
    put.flush({ dismissed: false, goal: null, hintsSeen: [] });
  });

  it('a used account with an empty server row keeps the local state', async () => {
    signIn();
    await settle();
    expectGet({ dismissed: false, goal: null, hintsSeen: [] });
    await settle();
    await settle();
    // The reset fired on the empty row and stored it back: the first PUT is
    // the empty merge, before the user has done anything.
    const put1 = http.expectOne(
      (r: HttpRequest<unknown>) => r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put1.request.body).toEqual({ dismissed: false, goal: null, hintsSeen: [] });
    put1.flush({ dismissed: false, goal: null, hintsSeen: [] });
    await settle();
    // The user then picks up a hint; it is pushed like any local-only state.
    onboarding.markHint('accounts');
    await settle();
    await settle();
    const put2 = http.expectOne(
      (r: HttpRequest<unknown>) => r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put2.request.body).toEqual({ dismissed: false, goal: null, hintsSeen: ['accounts'] });
    put2.flush({ dismissed: false, goal: null, hintsSeen: ['accounts'] });
    await settle();
    // A second sign-in of the same account pulls the empty row again, but the
    // reset guard already consumed it once, so the hint survives the merge.
    auth.user.set(null);
    await settle();
    await settle();
    signIn();
    await settle();
    await settle();
    expectGet({ dismissed: false, goal: null, hintsSeen: [] });
    await settle();
    await settle();
    await settle();
    expect(onboarding.state().hintsSeen).toEqual(['accounts']);
    // The merge stored the hint back, as any local-only state does.
    const put3 = http.expectOne(
      (r: HttpRequest<unknown>) => r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put3.request.body).toEqual({ dismissed: false, goal: null, hintsSeen: ['accounts'] });
    put3.flush({ dismissed: false, goal: null, hintsSeen: ['accounts'] });
    await settle();
    await settle();
    await settle();
  });

  it('keeps working when the API is unreachable', async () => {
    signIn();
    await settle();
    const req = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'GET' && r.url.includes('/onboarding'),
    );
    req.flush('offline', { status: 0, statusText: 'Network error' });
    await settle();
    // The local state stands and the welcome still works.
    expect(onboarding.state().dismissed).toBe(false);
    onboarding.completeWelcome('bills');
    await settle();
    expect(onboarding.state().dismissed).toBe(false);
    expect(onboarding.state().welcomeSeen).toBe(true);
    expect(onboarding.state().goal).toBe('bills');
    // The local write is still pushed: the API may be back.
    const put = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put.request.body).toEqual({
      dismissed: false,
      goal: 'bills',
      hintsSeen: [],
    });
    put.flush({ dismissed: false, goal: 'bills', hintsSeen: [] });
  });

  it('does not call the API while signed out', () => {
    onboarding.dismiss();
    http.expectNone((r: HttpRequest<unknown>) => true);
    expect(onboarding.state().dismissed).toBe(true);
  });

  it('a second sign-in for the same user does not pull again', async () => {
    signIn();
    await settle();
    expectGet({ dismissed: true, goal: 'spend', hintsSeen: [] });
    await settle();
    auth.user.set(null);
    await settle();
    signIn();
    await settle();
    expectGet({ dismissed: true, goal: 'spend', hintsSeen: [] });
    await settle();
    http.expectNone(
      (r: HttpRequest<unknown>) =>
        r.method === 'PUT' && r.url.includes('/onboarding'),
    );
  });
});
