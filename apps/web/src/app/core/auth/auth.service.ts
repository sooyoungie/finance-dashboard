import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthResponse,
  AuthUser,
  Credentials,
  RegisterPayload,
} from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly base = `${environment.apiUrl}/auth`;

  /** Access token is kept in memory only; the refresh token lives in an httpOnly cookie. */
  readonly accessToken = signal<string | null>(null);
  readonly user = signal<AuthUser | null>(null);
  readonly isAuthenticated = computed(() => this.user() !== null);

  login(credentials: Credentials): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.base}/login`, credentials, {
        withCredentials: true,
      })
      .pipe(tap((res) => this.setSession(res)));
  }

  register(payload: RegisterPayload): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.base}/register`, payload, {
        withCredentials: true,
      })
      .pipe(tap((res) => this.setSession(res)));
  }

  /** Uses the httpOnly refresh cookie to obtain a new access token. */
  refresh(): Observable<{ accessToken: string }> {
    return this.http
      .post<{ accessToken: string }>(`${this.base}/refresh`, {}, {
        withCredentials: true,
      })
      .pipe(tap((res) => this.accessToken.set(res.accessToken)));
  }

  me(): Observable<AuthUser> {
    return this.http
      .get<AuthUser>(`${this.base}/me`)
      .pipe(tap((user) => this.user.set(user)));
  }

  logout(): void {
    this.http
      .post(`${this.base}/logout`, {}, { withCredentials: true })
      .subscribe({ complete: () => this.clearSession() });
    this.clearSession();
  }

  private setSession(res: AuthResponse): void {
    this.accessToken.set(res.accessToken);
    this.user.set(res.user);
  }

  clearSession(): void {
    this.accessToken.set(null);
    this.user.set(null);
    void this.router.navigate(['/login']);
  }
}
