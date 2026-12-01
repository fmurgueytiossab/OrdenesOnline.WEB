import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';

export interface ContactoCliente {
  cosabcli: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  esMancomunado: boolean;
  descripcion: string;
  correos: string[];
  celular: string;
  paisCelular: string | null;
  numeroNacional: string;
  celularSugerido?: string | null;
  celularHistorico?: boolean;
  puedeEditar: boolean;
  revision: string;
}

export interface PaginaMisClientes {
  pagina: number;
  tamanoPagina: number;
  total: number;
  clientes: ContactoCliente[];
}

export interface PaisTelefono {
  pais: string;
  prefijo: string;
}

export interface CambiosContacto {
  revision: string;
  correos?: string[];
  celular?: { pais: string | null; numero: string };
}

@Injectable({ providedIn: 'root' })
export class MisClientesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/Cliente/mis-clientes`;

  listar(pagina: number, tamano: number, filtro: string) {
    const params = new HttpParams().set('page', pagina).set('pageSize', tamano).set('q', filtro);
    return this.http.get<PaginaMisClientes>(this.url, { params });
  }

  paisesTelefono() {
    return this.http.get<PaisTelefono[]>(`${this.url}/paises-telefono`);
  }

  actualizar(cosabcli: string, cambios: CambiosContacto) {
    return this.http.post<ContactoCliente>(`${this.url}/${encodeURIComponent(cosabcli)}/contacto`, cambios);
  }
}
