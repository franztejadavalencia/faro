import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  DuenoNegocio,
  FiltroBitacoraPlataforma,
  FiltroNegocios,
  NegocioAdmin,
  RegistroBitacoraPlataforma,
} from '../models/plataforma.model';

/** Admin de plataforma (D16): negocios, clave y 2FA del dueño y bitácora de plataforma. */
@Injectable({ providedIn: 'root' })
export class PlataformaService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/plataforma`;

  negocios(filtro: FiltroNegocios = {}): Observable<Pagina<NegocioAdmin>> {
    return this.http.get<Pagina<NegocioAdmin>>(`${this.url}/negocios`, {
      params: toHttpParams(filtro),
    });
  }

  suspender(id: number, motivo: string): Observable<NegocioAdmin> {
    return this.http.post<NegocioAdmin>(
      `${this.url}/negocios/${id}/suspender`,
      { motivo },
    );
  }

  activar(id: number, motivo?: string): Observable<NegocioAdmin> {
    return this.http.post<NegocioAdmin>(`${this.url}/negocios/${id}/activar`, {
      motivo,
    });
  }

  /** `codigo` es el de la 2FA del **admin**. La clave temporal llega una sola vez. */
  restablecerClave(
    id: number,
    codigo: string,
    motivo?: string,
  ): Observable<{ claveTemporal: string }> {
    return this.http.post<{ claveTemporal: string }>(
      `${this.url}/negocios/${id}/dueno/restablecer-clave`,
      { codigo, motivo },
    );
  }

  desbloquear(id: number, motivo?: string): Observable<DuenoNegocio> {
    return this.http.post<DuenoNegocio>(
      `${this.url}/negocios/${id}/dueno/desbloquear`,
      { motivo },
    );
  }

  restablecer2fa(
    id: number,
    codigo: string,
    motivo: string,
  ): Observable<DuenoNegocio> {
    return this.http.post<DuenoNegocio>(
      `${this.url}/negocios/${id}/dueno/restablecer-2fa`,
      { codigo, motivo },
    );
  }

  /** Del más reciente al más antiguo. */
  bitacora(
    filtro: FiltroBitacoraPlataforma = {},
  ): Observable<Pagina<RegistroBitacoraPlataforma>> {
    return this.http.get<Pagina<RegistroBitacoraPlataforma>>(
      `${this.url}/bitacora`,
      { params: toHttpParams(filtro) },
    );
  }
}
