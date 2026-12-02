import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { ClienteSearchResult } from '../Model/ClienteSearchResult';

export interface SaldosClienteBvl {
  soles: number;
  dolares: number;
  fechaCorte: string;
}

export interface TenenciaClienteBvl {
  instrumento: string;
  esBono: boolean;
  cantidad: number;
  fechaCorte: string;
}

@Injectable({ providedIn: 'root' })
export class ClienteService {
  private readonly apiUrl = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  saldosBvl(cosabcli: string): Observable<SaldosClienteBvl> {
    const url = this.apiUrl + '/Cliente/' + encodeURIComponent(cosabcli) + '/saldos-bvl';
    return this.http.get<SaldosClienteBvl>(url);
  }

  tenenciaBvl(cosabcli: string, instrumento: string): Observable<TenenciaClienteBvl> {
    const url = this.apiUrl + '/Cliente/' + encodeURIComponent(cosabcli) + '/tenencia-bvl';
    return this.http.get<TenenciaClienteBvl>(url, { params: { instrumento } });
  }

  buscar(query: string, limit = 20): Observable<ClienteSearchResult[]> {
    const params = new HttpParams()
      .set('q', query.trim())
      .set('limit', limit.toString());

    return this.http.get<ClienteSearchResult[]>(`${this.apiUrl}/Cliente/buscar`, { params });
  }
}
