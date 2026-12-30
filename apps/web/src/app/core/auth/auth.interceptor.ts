import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService, SESSION_CHECK } from './auth.service';

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

/**
 * Attaches the Bearer access token and, on a 401, tries one silent refresh
 * (using the httpOnly cookie) before retrying the original request once.
 *
 * A failed refresh only ends the session when the server said the session is
 * gone (401/403). A network blip or a 5xx must not log the user out, because
 * that would throw away a perfectly valid cookie.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();
  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  const isAuthCall = AUTH_PATHS.some((path) => req.url.includes(path));
  const isRetry = req.headers.has('X-FD-Retry') || req.context.get(SESSION_CHECK);

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || isAuthCall || isRetry) {
        return throwError(() => error);
      }
      return auth.refresh().pipe(
        switchMap((res) =>
          next(
            req.clone({
              setHeaders: {
                Authorization: `Bearer ${res.accessToken}`,
                'X-FD-Retry': '1',
              },
            }),
          ),
        ),
        catchError((refreshError: HttpErrorResponse) => {
          const sessionGone =
            refreshError?.status === 401 || refreshError?.status === 403;
          if (sessionGone) {
            auth.clearSession();
            return throwError(() => error);
          }
          // A 5xx or network failure during refresh is the real problem:
          // surface it instead of the original 401, so the caller can tell an
          // outage apart from a signed-out session.
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
