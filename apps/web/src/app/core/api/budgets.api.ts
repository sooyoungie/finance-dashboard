import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Budget } from './api.models';

@Injectable({ providedIn: 'root' })
export class BudgetsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/budgets`;

  list(month?: string): Observable<Budget[]> {
    const params = month ? new HttpParams().set('month', month) : undefined;
    return this.http.get<Budget[]>(this.base, { params });
  }

  create(payload: {
    categoryId: string;
    month: string;
    limitMinor: number;
  }): Observable<Budget> {
    return this.http.post<Budget>(this.base, payload);
  }

  update(id: string, payload: { limitMinor?: number; month?: string }): Observable<Budget> {
    return this.http.patch<Budget>(`${this.base}/${id}`, payload);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
