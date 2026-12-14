import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CashflowPoint,
  CategoryTotal,
  Forecast,
  Insights,
  ReportQuery,
  Summary,
} from './api.models';

@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/reports`;

  summary(query: ReportQuery = {}): Observable<Summary> {
    return this.http.get<Summary>(`${this.base}/summary`, {
      params: this.params(query),
    });
  }

  byCategory(query: ReportQuery = {}): Observable<CategoryTotal[]> {
    return this.http.get<CategoryTotal[]>(`${this.base}/by-category`, {
      params: this.params(query),
    });
  }

  cashflow(months = 6): Observable<CashflowPoint[]> {
    return this.http.get<CashflowPoint[]>(`${this.base}/cashflow`, {
      params: new HttpParams().set('months', months),
    });
  }

  insights(): Observable<Insights> {
    return this.http.get<Insights>(`${this.base}/insights`);
  }

  forecast(months = 6): Observable<Forecast> {
    return this.http.get<Forecast>(`${this.base}/forecast`, {
      params: new HttpParams().set('months', months),
    });
  }

  private params(query: ReportQuery): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value) {
        params = params.set(key, value);
      }
    }
    return params;
  }
}
