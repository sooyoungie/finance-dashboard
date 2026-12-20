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
    expect(onboarding.state().dismissed).toBe(true);
    expect(onboarding.state().goal).toBe('bills');
    // The local write is still pushed: the API may be back.
    const put = http.expectOne(
      (r: HttpRequest<unknown>) =>
        r.method === 'PUT' && r.url.includes('/onboarding'),
    );
    expect(put.request.body).toEqual({
      dismissed: true,
      goal: 'bills',
      hintsSeen: [],
    });
    put.flush({ dismissed: true, goal: 'bills', hintsSeen: [] });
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
