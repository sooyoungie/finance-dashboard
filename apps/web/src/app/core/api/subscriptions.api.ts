import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Frequency,
  Subscription,
  SubscriptionReminder,
} from './api.models';

export interface SubscriptionPayload {
  name: string;
  amountMinor: number;
  currency?: string;
  accountId?: string;
  categoryId?: string;
  frequency?: Frequency;
  interval?: number;
  nextPaymentOn: string;
  reminderDays?: number;
  notes?: string;
  isActive?: boolean;
}

@Injectable({ providedIn: 'root' })
export class SubscriptionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/subscriptions`;

  list(): Observable<Subscription[]> {
    return this.http.get<Subscription[]>(this.base);
  }

  reminders(days = 7): Observable<SubscriptionReminder> {
    return this.http.get<SubscriptionReminder>(`${this.base}/reminders`, {
      params: { days },
    });
  }

  create(payload: SubscriptionPayload): Observable<Subscription> {
    return this.http.post<Subscription>(this.base, payload);
  }

  update(
    id: string,
    payload: Partial<SubscriptionPayload>,
  ): Observable<Subscription> {
    return this.http.patch<Subscription>(`${this.base}/${id}`, payload);
  }

  pay(id: string): Observable<{ paidOn: string; transactionId: string | null }> {
    return this.http.post<{ paidOn: string; transactionId: string | null }>(
      `${this.base}/${id}/pay`,
      {},
    );
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
