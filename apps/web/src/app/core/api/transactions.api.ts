import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateTransactionPayload,
  ImportResult,
  Paginated,
  Transaction,
  TransactionQuery,
} from './api.models';

@Injectable({ providedIn: 'root' })
export class TransactionsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/transactions`;

  list(query: TransactionQuery = {}): Observable<Paginated<Transaction>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<Paginated<Transaction>>(this.base, { params });
  }

  create(payload: CreateTransactionPayload): Observable<Transaction> {
    return this.http.post<Transaction>(this.base, payload);
  }

  update(id: string, payload: Partial<CreateTransactionPayload>): Observable<Transaction> {
    return this.http.patch<Transaction>(`${this.base}/${id}`, payload);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  /** Downloads matching transactions as CSV text. */
  exportCsv(query: TransactionQuery = {}): Observable<string> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get(`${this.base}/export`, {
      params,
      responseType: 'text',
    });
  }

  importCsv(csv: string): Observable<ImportResult> {
    return this.http.post<ImportResult>(`${this.base}/import`, { csv });
  }
}
