import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Goal } from './api.models';

export interface GoalPayload {
  name: string;
  targetMinor: number;
  targetDate?: string;
  linkedAccountId?: string;
}

@Injectable({ providedIn: 'root' })
export class GoalsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/goals`;

  list(): Observable<Goal[]> {
    return this.http.get<Goal[]>(this.base);
  }

  create(payload: GoalPayload): Observable<Goal> {
    return this.http.post<Goal>(this.base, payload);
  }

  update(id: string, payload: Partial<GoalPayload>): Observable<Goal> {
    return this.http.patch<Goal>(`${this.base}/${id}`, payload);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
