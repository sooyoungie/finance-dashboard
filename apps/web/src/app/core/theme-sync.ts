import { effect, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth/auth.service';
import { UsersApi } from './api/users.api';
import { ThemeService } from './theme/theme.service';

/**
 * Cross-device sync for the theme. When a user signs in (or a session is
 * restored), the account's theme is applied to this device, so a choice on
 * the phone also holds on the laptop. A change made in Settings is stored by
 * the settings page itself; this service only pulls once per sign-in and
 * never pushes, because the picker already writes to the account on every
 * change. When the API is unreachable, the local choice stands and the next
 * sign-in retries.
 */
@Injectable({ providedIn: 'root' })
export class ThemeSync {
  private readonly auth = inject(AuthService);
  private readonly theme = inject(ThemeService);
  private readonly api = inject(UsersApi);

  /** The user id the loaded account theme belongs to; guards double loads. */
  private loadedFor: string | null = null;

  constructor() {
    // The user signal flips on login/register/restore/logout, so this one
    // effect covers every entry path, including a hard reload with a session.
    effect(() => {
      const user = this.auth.user();
      if (user) {
        void this.pull(user.id);
      } else {
        this.loadedFor = null;
      }
    });
  }

  private async pull(userId: string): Promise<void> {
    if (this.loadedFor === userId) {
      return;
    }
    this.loadedFor = userId;
    try {
      const settings = await firstValueFrom(this.api.me());
      // The user may have signed out while the request was in flight.
      if (this.auth.user()?.id !== userId) {
        return;
      }
      this.theme.applyRemote(settings.theme);
    } catch {
      // Offline or the API is old: the local choice stands. The next
      // sign-in retries the pull.
    }
  }
}
