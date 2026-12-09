import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  Ajuste,
  AjusteResumen,
  CrearAjuste,
  FiltroAjustes,
} from '../models/ajuste.model';

/** Inventario inicial y ajustes (D7). Sin `ajustes_inventario.ver_costos` la API omite costos y valores. */
@Injectable({ providedIn: 'root' })
export class AjusteInventarioService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/ajustes-inventario`;

  /** Por defecto el mes en curso y sin anulados. */
  listar(filtro: FiltroAjustes = {}): Observable<Pagina<AjusteResumen>> {
    return this.http.get<Pagina<AjusteResumen>>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Ajuste> {
    return this.http.get<Ajuste>(`${this.url}/${id}`);
  }

  /** Sin clave de idempotencia: un reenvío repetiría el ajuste (V3, A1). */
  crear(datos: CrearAjuste): Observable<Ajuste> {
    return this.http.post<Ajuste>(this.url, datos);
  }

  /** 400 si el mes está cerrado, hay salidas posteriores o ya está anulado. */
  anular(id: number, motivo: string): Observable<Ajuste> {
    return this.http.post<Ajuste>(`${this.url}/${id}/anular`, { motivo });
  }
}
