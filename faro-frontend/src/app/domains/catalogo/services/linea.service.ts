import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { toHttpParams } from '@shared/utils/http-params.util';
import { FiltroLineas, Linea } from '../models/linea.model';

/** Líneas de productos del negocio (D4, spec §4.4). */
@Injectable({ providedIn: 'root' })
export class LineaService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/lineas`;

  /** Por defecto solo las activas. */
  listar(filtro: FiltroLineas = {}): Observable<Pagina<Linea>> {
    return this.http.get<Pagina<Linea>>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Linea> {
    return this.http.get<Linea>(`${this.url}/${id}`);
  }

  crear(nombre: string): Observable<Linea> {
    return this.http.post<Linea>(this.url, { nombre });
  }

  renombrar(id: number, nombre: string): Observable<Linea> {
    return this.http.patch<Linea>(`${this.url}/${id}`, { nombre });
  }

  /** Baja lógica; 409 si la línea tiene productos activos. */
  desactivar(id: number): Observable<Linea> {
    return this.http.delete<Linea>(`${this.url}/${id}`);
  }

  reactivar(id: number): Observable<Linea> {
    return this.http.post<Linea>(`${this.url}/${id}/reactivar`, {});
  }
}
