import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Restores the session on a hard reload. The access token survives in
 * sessionStorage inside the tab, so a reload with a valid token only needs
 * `/me`; otherwise the httpOnly refresh cookie is exchanged for a new token.
 * Only a real 401/403 sends the user to the login screen.
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  auth.restoring.set(true);

  const restore$ = auth.accessToken()
    ? auth.me()
    : auth.refresh().pipe(switchMap(() => auth.me()));

  return restore$.pipe(
    map(() => {
      auth.restoring.set(false);
      return true;
    }),
    catchError((error) => {
      auth.restoring.set(false);
      const status = (error as { status?: number })?.status;
      if (status === 401 || status === 403) {
        auth.clearSession();
        return of(router.createUrlTree(['/login']));
      }
      // Network trouble or a server error: keep the user here and let the
      // page show its own "couldn't load, try again" state.
      return of(true);
    }),
  );
};

/** Keeps already-authenticated users away from /login and /register. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/']) : true;
};
