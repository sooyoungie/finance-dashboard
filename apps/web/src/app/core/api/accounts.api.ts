import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Account, CreateAccountPayload } from './api.models';

@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/accounts`;

  list(includeArchived = false): Observable<Account[]> {
    const params = includeArchived ? new HttpParams().set('archived', 'true') : undefined;
    return this.http.get<Account[]>(this.base, { params });
  }

  create(payload: CreateAccountPayload): Observable<Account> {
    return this.http.post<Account>(this.base, payload);
  }

  update(id: string, payload: Partial<CreateAccountPayload>): Observable<Account> {
    return this.http.patch<Account>(`${this.base}/${id}`, payload);
  }

  archive(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/archive`, {});
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
