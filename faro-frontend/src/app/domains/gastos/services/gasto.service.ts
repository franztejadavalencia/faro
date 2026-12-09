import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  CopiarRecurrentes,
  CrearGasto,
  FiltroGastos,
  Gasto,
  GastoRecurrente,
  PaginaGastos,
  ResultadoCopia,
  ResultadoGasto,
} from '../models/gasto.model';

/** Gastos indirectos (D11). El módulo no tiene `ver_costos`: todos los montos llegan siempre. */
@Injectable({ providedIn: 'root' })
export class GastoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/gastos`;

  /** Por defecto el mes en curso y sin anulados; el `resumen` es de todo el filtro. */
  listar(filtro: FiltroGastos = {}): Observable<PaginaGastos> {
    return this.http.get<PaginaGastos>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Gasto> {
    return this.http.get<Gasto>(`${this.url}/${id}`);
  }

  /**
   * 201 si el gasto es nuevo y **200 si la clave ya estaba guardada** (decisión 212): las dos son un gasto
   * guardado, y `repetida` las distingue para avisar. El backend no compara el cuerpo en un reenvío.
   */
  crear(datos: CrearGasto): Observable<ResultadoGasto> {
    return this.http
      .post<Gasto>(this.url, datos, { observe: 'response' })
      .pipe(
        map((r) => ({ gasto: r.body as Gasto, repetida: r.status === 200 })),
      );
  }

  /** 400 si el mes está cerrado o ya está anulado. Se anula con su misma fecha (decisión 55). */
  anular(id: number, motivo: string): Observable<Gasto> {
    return this.http.post<Gasto>(`${this.url}/${id}/anular`, { motivo });
  }

  /** Los recurrentes vigentes del mes **anterior** al de `fecha` (por defecto, hoy). */
  recurrentes(fecha?: string): Observable<GastoRecurrente[]> {
    const params = fecha ? new HttpParams().set('fecha', fecha) : undefined;
    return this.http.get<GastoRecurrente[]>(`${this.url}/recurrentes`, {
      params,
    });
  }

  /** Sin `claveEnvio`: ya es idempotente por `uq_gasto_origen` (decisión 212); lo copiado vuelve en `yaCopiados`. */
  copiarRecurrentes(datos: CopiarRecurrentes): Observable<ResultadoCopia> {
    return this.http.post<ResultadoCopia>(
      `${this.url}/copiar-recurrentes`,
      datos,
    );
  }
}
