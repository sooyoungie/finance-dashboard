import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Attaches the Bearer access token and, on a 401, tries one silent refresh
 * (using the httpOnly cookie) before retrying the original request once.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();
  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  const isAuthCall =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/register') ||
    req.url.includes('/auth/refresh');

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !isAuthCall) {
        return auth.refresh().pipe(
          switchMap((res) =>
            next(
              req.clone({
                setHeaders: { Authorization: `Bearer ${res.accessToken}` },
              }),
            ),
          ),
          catchError(() => {
            auth.clearSession();
            return throwError(() => error);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
