import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AssetType,
  InvestmentTransaction,
  InvestmentTxType,
  Portfolio,
} from './api.models';

export interface CreateAssetPayload {
  type: AssetType;
  name: string;
  tickerOrCode?: string;
}

export interface CreateInvestmentTxPayload {
  assetId: string;
  type: InvestmentTxType;
  units: number;
  pricePerUnit: number;
  feeMinor?: number;
  occurredOn: string;
  fundingAccountId?: string;
}

@Injectable({ providedIn: 'root' })
export class InvestmentsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/investments`;

  portfolio(): Observable<Portfolio> {
    return this.http.get<Portfolio>(`${this.base}/portfolio`);
  }

  createAsset(payload: CreateAssetPayload): Observable<unknown> {
    return this.http.post(`${this.base}/assets`, payload);
  }

  removeAsset(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/assets/${id}`);
  }

  addPrice(assetId: string, priceMinor: number, pricedOn: string): Observable<unknown> {
    return this.http.post(`${this.base}/assets/${assetId}/prices`, { priceMinor, pricedOn });
  }

  transactions(assetId?: string): Observable<InvestmentTransaction[]> {
    const params = assetId ? new HttpParams().set('assetId', assetId) : undefined;
    return this.http.get<InvestmentTransaction[]>(`${this.base}/transactions`, { params });
  }

  createTransaction(payload: CreateInvestmentTxPayload): Observable<unknown> {
    return this.http.post(`${this.base}/transactions`, payload);
  }
}
