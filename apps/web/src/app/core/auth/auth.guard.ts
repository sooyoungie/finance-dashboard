import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { finalize, map, tap } from 'rxjs';
import { AuthService } from './auth.service';

/** Cancellation also ends the loading state, even if no HTTP response arrives. */
function restore(auth: AuthService, url: string) {
  auth.failedRestoreUrl.set(null);
  auth.restoring.set(true);
  return auth.checkSession().pipe(
    tap((outcome) => {
      if (outcome.kind === 'offline') auth.failedRestoreUrl.set(url);
    }),
    finalize(() => auth.restoring.set(false)),
  );
}

/** A failed check never grants access to the private shell. */
export const authGuard: CanActivateFn = (_, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.user()) return true;

  return restore(auth, state.url).pipe(
    map((outcome) => {
      if (outcome.kind === 'guest') return router.createUrlTree(['/login']);
      return outcome.kind === 'in';
    }),
  );
};

/** Keeps already-authenticated users away from /login and /register. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? router.createUrlTree(['/']) : true;
};

/** Only a verified user skips the public page and falls through to Overview. */
export const landingCanMatch: CanMatchFn = (route) => {
  const auth = inject(AuthService);
  if (auth.user()) return false;
  // Section links must work without probing a failed API again.
  if (inject(Router).routerState.snapshot.root.firstChild?.routeConfig === route) return true;
  return restore(auth, '/').pipe(map((outcome) => outcome.kind !== 'in'));
};
