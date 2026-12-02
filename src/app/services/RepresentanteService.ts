import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Representante } from '../Model/Representante';
import { LoginResponse } from '../Model/LoginResponse';
import { ANONYMOUS_REQUEST } from '../Auth/auth.interceptor';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class RepresentanteService {

  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

login(correo: string, password: string): Observable<LoginResponse> {
  return this.http.post<LoginResponse>(
    `${this.apiUrl}/Representante/login`,
    { correo, password },
    { context: new HttpContext().set(ANONYMOUS_REQUEST, true) }
  );
}

  getMe(): Observable<Representante> {
    return this.http.get<Representante>(`${this.apiUrl}/Representante/me`);
  }

  updatePassword(token: string, password: string): Observable<any> {
    return this.http.post(
      `${this.apiUrl}/Representante/update-password`,
      { token, password }
    );
  }
}
