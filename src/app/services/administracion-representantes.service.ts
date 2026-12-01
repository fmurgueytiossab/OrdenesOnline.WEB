import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { Persona } from './representantes-configuracion.service';

export interface RepresentanteAdministrado extends Persona {
  dni: string;
  codigoTrabajador: string | null;
  esAdmin: boolean;
  codigosGestor?: string[];
}

export interface AdministracionRepresentantes {
  revision: string;
  administradorId: number;
  representantes: RepresentanteAdministrado[];
}

export interface DatosRepresentante {
  nombre: string;
  correoCorporativo: string;
  dni: string;
  codigoTrabajador: string | null;
  codigosGestor?: string[];
}

@Injectable({ providedIn: 'root' })
export class AdministracionRepresentantesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/Representantes/administracion`;

  listar() {
    return this.http.get<AdministracionRepresentantes>(this.url);
  }

  guardar(id: number | null, revision: string, datos: DatosRepresentante) {
    const url = id === null ? this.url : `${this.url}/${id}`;
    return this.http.post<AdministracionRepresentantes>(url, { ...datos, revision });
  }

  cambiarEstado(id: number, revision: string, activo: boolean) {
    const accion = activo ? 'reactivar' : 'baja';
    return this.http.post<AdministracionRepresentantes>(`${this.url}/${id}/${accion}`, { revision });
  }
}
