import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Theme } from '../theme/theme.service';

/**
 * The signed-in user's own settings. The server owns the row; the web keeps
 * the theme locally too, so the palette applies before the first request
 * comes back.
 */
export interface UserSettings {
  displayName: string | null;
  email: string;
  theme: Theme;
}

@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/users`;

  me(): Observable<UserSettings> {
    return this.http.get<UserSettings>(`${this.base}/me`);
  }

  update(payload: { displayName?: string | null; theme?: Theme }): Observable<UserSettings> {
    return this.http.put<UserSettings>(`${this.base}/me`, payload);
  }
}
