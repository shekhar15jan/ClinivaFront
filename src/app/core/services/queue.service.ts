import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CheckInRequest, QueueToken } from '../models/queue.model';
import { ApiResponse } from '../models/common.model';
import { environment } from '../../../environments/environment';

/** The patient queue and tokens (CLIN-96, A3). The server limits a doctor to their own queue. */
@Injectable({
  providedIn: 'root',
})
export class QueueService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl}/hms/queue`;

  /** One doctor's queue for a day (today when no date is given), in token order. */
  list(doctorId: string, date?: string): Observable<ApiResponse<QueueToken[]>> {
    let params = new HttpParams().set('doctorId', doctorId);
    if (date) params = params.set('date', date);
    return this.http.get<ApiResponse<QueueToken[]>>(this.apiUrl, { params });
  }

  checkIn(request: CheckInRequest): Observable<ApiResponse<QueueToken>> {
    return this.http.post<ApiResponse<QueueToken>>(`${this.apiUrl}/check-in`, request);
  }

  call(id: string): Observable<ApiResponse<QueueToken>> {
    return this.http.post<ApiResponse<QueueToken>>(`${this.apiUrl}/${id}/call`, {});
  }

  start(id: string): Observable<ApiResponse<QueueToken>> {
    return this.http.post<ApiResponse<QueueToken>>(`${this.apiUrl}/${id}/start`, {});
  }

  skip(id: string): Observable<ApiResponse<QueueToken>> {
    return this.http.post<ApiResponse<QueueToken>>(`${this.apiUrl}/${id}/skip`, {});
  }

  done(id: string): Observable<ApiResponse<QueueToken>> {
    return this.http.post<ApiResponse<QueueToken>>(`${this.apiUrl}/${id}/done`, {});
  }
}
