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
  /** Cache-busted avatar URL, or null when the initial shows instead. */
  avatarUrl: string | null;
}

@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/users`;

  me(): Observable<UserSettings> {
    return this.http.get<UserSettings>(`${this.base}/me`);
  }

  /** The absolute base of /users/me, for resolving relative avatar URLs. */
  meUrl(): string {
    return `${this.base}/me`;
  }

  update(payload: { displayName?: string | null; theme?: Theme }): Observable<UserSettings> {
    return this.http.put<UserSettings>(`${this.base}/me`, payload);
  }

  uploadAvatar(file: File): Observable<UserSettings> {
    const form = new FormData();
    form.append('file', file);
    return this.http.put<UserSettings>(`${this.base}/me/avatar`, form);
  }

  removeAvatar(): Observable<UserSettings> {
    return this.http.delete<UserSettings>(`${this.base}/me/avatar`);
  }

  /**
   * The avatar bytes as a blob URL for an <img src>. The download route
   * needs the Bearer header, which an <img> cannot send, so the bytes go
   * through the auth interceptor first and the URL is a local object URL.
   */
  avatarBlobUrl(): Promise<string> {
    return new Promise((resolve, reject) => {
      this.http
        .get(`${this.base}/me/avatar`, { responseType: 'blob' })
        .subscribe({
          next: (blob) => resolve(URL.createObjectURL(blob)),
          error: reject,
        });
    });
  }
}
