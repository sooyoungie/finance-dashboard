import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Analytics } from '../analytics';
import {
  AuthResponse,
  AuthUser,
  Credentials,
  RegisterPayload,
} from './auth.models';

const TOKEN_KEY = 'fd.accessToken';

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
  // `/me` could not be reached (offline or 5xx). Not a logout, and not a
  // reason to mount a shell with no user: the app root offers a retry.
  readonly restoreFailed = signal(false);

  /** One in-flight refresh, shared, so concurrent 401s rotate the token once. */
  private refresh$: Observable<{ accessToken: string }> | null = null;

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
        .post<{ accessToken: string }>(
          `${this.base}/refresh`,
          {},
          { withCredentials: true },
        )
        .pipe(
          tap((res) => this.setToken(res.accessToken)),
          tap({
            finalize: () => {
              this.refresh$ = null;
            },
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
    }
    return this.refresh$;
  }

  me(): Observable<AuthUser> {
    return this.http
      .get<AuthUser>(`${this.base}/me`)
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
    this.accessToken.set(null);
    this.user.set(null);
    this.refresh$ = null;
    this.restoreFailed.set(false);
    writeToken(null);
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
