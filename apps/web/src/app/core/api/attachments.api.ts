import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Attachment } from './api.models';

@Injectable({ providedIn: 'root' })
export class AttachmentsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/attachments`;

  list(transactionId?: string): Observable<Attachment[]> {
    const params = transactionId
      ? new HttpParams().set('transactionId', transactionId)
      : undefined;
    return this.http.get<Attachment[]>(this.base, { params });
  }

  upload(transactionId: string, file: File): Observable<Attachment> {
    const form = new FormData();
    form.set('transactionId', transactionId);
    form.set('file', file);
    return this.http.post<Attachment>(this.base, form);
  }

  download(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/download`, { responseType: 'blob' });
  }

  /** Raw fetch for `<img src>` thumbnails; the auth interceptor adds the header. */
  async downloadAsObjectUrl(id: string): Promise<string> {
    const blob = await new Promise<Blob>((resolve, reject) => {
      this.download(id).subscribe({ next: resolve, error: reject });
    });
    return URL.createObjectURL(blob);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  /** Browser URL for an attachment (auth handled by a query-token fetch). */
  downloadUrl(id: string): string {
    return `${this.base}/${id}/download`;
  }
}
