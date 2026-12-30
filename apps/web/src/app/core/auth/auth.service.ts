import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  catchError,
  defer,
  finalize,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
  timeout,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { Analytics } from '../analytics';
import { AuthResponse, AuthUser, Credentials, RegisterPayload } from './auth.models';

// Bound the entire restore, including a possible refresh and second profile call.
const RESTORE_TIMEOUT_MS = 4_000;
const TOKEN_KEY = 'fd.accessToken';

/**
 * Marks a request made only to check the session. The interceptor still
 * attaches the bearer token, but leaves refresh and redirects to the session
 * check itself, so it owns the single retry and sees the real final error.
 */
export const SESSION_CHECK = new HttpContextToken<boolean>(() => false);

/** Outcome of one session check. */
export type SessionOutcome =
  { kind: 'in'; user?: AuthUser } | { kind: 'guest' } | { kind: 'offline' };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly analytics = inject(Analytics);
  private readonly base = `${environment.apiUrl}/auth`;

  /**
   * Access token is kept in memory and mirrored to sessionStorage so a reload
   * inside the same tab does not throw the user back to the login screen. The
   * refresh token stays in the httpOnly cookie; it is never read here.
   */
  readonly accessToken = signal<string | null>(readToken());
  readonly user = signal<AuthUser | null>(null);
  readonly isAuthenticated = computed(() => this.user() !== null);
  /** True while the app is trying to restore a session on boot. */
  readonly restoring = signal(false);
  /** The attempted destination, even when the router cancelled before NavigationEnd. */
  readonly failedRestoreUrl = signal<string | null>(null);
  readonly restoreFailed = computed(() => this.failedRestoreUrl() !== null);

  /** One in-flight refresh, shared, so concurrent 401s rotate the token once. */
  private refresh$: Observable<{ accessToken: string }> | null = null;

  /** One in-flight session check, shared by the root matcher and guards. */
  private check$: Observable<SessionOutcome> | null = null;

  /**
   * Checks for a live session once, without assuming the server is reachable.
   * - `in`: this tab already has the user in memory.
   * - `guest`: the server answered and there is no session (401/403 on the
   *   refresh or on the profile).
   * - `offline`: the server did not answer properly (network, timeout, 5xx,
   *   429). The token, if any, is kept: this is not a logout.
   * The result is never cached across navigations.
   */
  checkSession(): Observable<SessionOutcome> {
    if (this.user()) {
      return of({ kind: 'in' });
    }
    if (!this.check$) {
      this.check$ = defer(() => {
        const refreshProfile = () => this.refresh().pipe(switchMap(() => this.meForCheck()));
        if (!this.accessToken()) return refreshProfile();
        return this.meForCheck().pipe(
          catchError((error) =>
            error?.status === 401 ? refreshProfile() : throwError(() => error),
          ),
        );
      }).pipe(
        timeout({ first: RESTORE_TIMEOUT_MS }),
        map((user): SessionOutcome => ({ kind: 'in', user })),
        catchError((error): Observable<SessionOutcome> => {
          if (error?.status === 401 || error?.status === 403) {
            this.forget();
            return of({ kind: 'guest' });
          }
          return of({ kind: 'offline' });
        }),
        finalize(() => {
          this.check$ = null;
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    }
    return this.check$;
  }

  /** Clears this tab's session without navigating anywhere. */
  forget(): void {
    this.accessToken.set(null);
    this.user.set(null);
    this.refresh$ = null;
    this.failedRestoreUrl.set(null);
    writeToken(null);
  }

  login(credentials: Credentials): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.base}/login`, credentials, {
        withCredentials: true,
      })
      .pipe(
        tap((res) => this.setSession(res)),
        tap({ next: () => this.analytics.event('login', { method: 'password' }) }),
      );
  }

  register(payload: RegisterPayload): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.base}/register`, payload, {
        withCredentials: true,
      })
      .pipe(
        tap((res) => this.setSession(res)),
        tap({ next: () => this.analytics.event('sign_up') }),
      );
  }

  /** Uses the httpOnly refresh cookie to obtain a new access token. */
  refresh(): Observable<{ accessToken: string }> {
    if (!this.refresh$) {
      this.refresh$ = this.http
        .post<{ accessToken: string }>(`${this.base}/refresh`, {}, { withCredentials: true })
        .pipe(
          tap((res) => this.setToken(res.accessToken)),
          tap({
            finalize: () => {
              this.refresh$ = null;
            },
          }),
          shareReplay({ bufferSize: 1, refCount: true }),
        );
    }
    return this.refresh$;
  }

  me(): Observable<AuthUser> {
    return this.http.get<AuthUser>(`${this.base}/me`).pipe(tap((user) => this.user.set(user)));
  }

  /**
   * Session-restoration profile call: bearer attached, but the interceptor
   * does not refresh or redirect on 401. The session check handles that once,
   * and a 503 from refresh must stay a 503 instead of surfacing as the 401.
   */
  private meForCheck(): Observable<AuthUser> {
    return this.http
      .get<AuthUser>(`${this.base}/me`, {
        context: new HttpContext().set(SESSION_CHECK, true),
      })
      .pipe(tap((user) => this.user.set(user)));
  }

  logout(): void {
    this.analytics.event('logout');
    this.http
      .post(`${this.base}/logout`, {}, { withCredentials: true })
      .subscribe({ complete: () => this.clearSession() });
    this.clearSession();
  }

  private setSession(res: AuthResponse): void {
    this.setToken(res.accessToken);
    this.user.set(res.user);
    this.analytics.identify(res.user.id);
  }

  private setToken(token: string): void {
    this.accessToken.set(token);
    writeToken(token);
  }

  clearSession(): void {
    this.forget();
    void this.router.navigate(['/login']);
  }
}

function readToken(): string | null {
  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    /* private mode with storage disabled: the in-memory token still works */
  }
}
