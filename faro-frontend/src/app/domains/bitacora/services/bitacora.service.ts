import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { FiltroBitacora, RegistroBitacora } from '../models/bitacora.model';

/** Bitácora del negocio (`bitacora.ver`): solo la del negocio de la sesión; nunca la de otro ni la de plataforma. */
@Injectable({ providedIn: 'root' })
export class BitacoraService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/bitacora`;

  /** Del más reciente al más antiguo. Solo manda los filtros que tienen valor. */
  listar(filtro: FiltroBitacora = {}): Observable<Pagina<RegistroBitacora>> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtro)) {
      if (valor !== null && valor !== undefined && valor !== '') {
        params = params.set(clave, String(valor));
      }
    }
    return this.http.get<Pagina<RegistroBitacora>>(this.url, { params });
  }

  /** Los códigos de evento, para el filtro. */
  eventos(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/eventos`);
  }
}
