import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from '../../core/models/common.model';
import { environment } from '../../../environments/environment';

export interface MyWhatsApp {
  number: string;
  secondStep: boolean;
  available: boolean;
}

/** A person's own WhatsApp number and whether they want a second sign-in code there. */
@Injectable({ providedIn: 'root' })
export class MyWhatsAppService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/hms/users/me/whatsapp`;

  get(): Observable<ApiResponse<MyWhatsApp>> {
    return this.http.get<ApiResponse<MyWhatsApp>>(this.baseUrl);
  }

  save(number: string, secondStep: boolean): Observable<ApiResponse<MyWhatsApp>> {
    return this.http.put<ApiResponse<MyWhatsApp>>(this.baseUrl, { number, secondStep });
  }
}
