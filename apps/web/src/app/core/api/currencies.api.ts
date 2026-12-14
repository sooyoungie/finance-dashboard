import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ConvertResult, CurrencyRate, CurrencySync } from './api.models';

@Injectable({ providedIn: 'root' })
export class CurrenciesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/currencies`;

  rates(): Observable<CurrencyRate[]> {
    return this.http.get<CurrencyRate[]>(`${this.base}/rates`);
  }

  sync(): Observable<CurrencySync> {
    return this.http.post<CurrencySync>(`${this.base}/sync`, {});
  }

  upsertRate(payload: {
    currency: string;
    rate: number;
    date: string;
  }): Observable<unknown> {
    return this.http.post(`${this.base}/rates`, payload);
  }

  convert(payload: {
    amount: number;
    from: string;
    to: string;
  }): Observable<ConvertResult> {
    return this.http.post<ConvertResult>(`${this.base}/convert`, payload);
  }
}
