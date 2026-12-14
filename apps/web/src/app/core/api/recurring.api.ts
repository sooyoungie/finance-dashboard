import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Frequency, RecurringRule, TransactionType } from './api.models';

export interface CreateRecurringPayload {
  templateType: TransactionType;
  templateAccountId: string;
  templateToAccountId?: string;
  templateCategoryId?: string;
  templateAmountMinor: number;
  templateNote?: string;
  frequency: Frequency;
  interval?: number;
  startDate: string;
  endDate?: string;
}

@Injectable({ providedIn: 'root' })
export class RecurringApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/recurring`;

  list(): Observable<RecurringRule[]> {
    return this.http.get<RecurringRule[]>(this.base);
  }

  create(payload: CreateRecurringPayload): Observable<RecurringRule> {
    return this.http.post<RecurringRule>(this.base, payload);
  }

  setActive(id: string, isActive: boolean): Observable<RecurringRule> {
    return this.http.patch<RecurringRule>(`${this.base}/${id}`, { isActive });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  runNow(): Observable<{ created: number }> {
    return this.http.post<{ created: number }>(`${this.base}/run`, {});
  }
}
