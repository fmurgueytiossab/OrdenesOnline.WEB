export interface FirmanteOrden {
  nombreCompleto: string;
  celular: string;
}

export interface ClienteSearchResult {
  cosabcli: string;
  nombreCompleto: string;
  emails: string[];
  nucel: string[];
  firmantes?: FirmanteOrden[];
  bloqueoMotivo: string | null;
}
