import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  CrearVentaResumida,
  FiltroVentas,
  PaginaVentas,
  ResultadoVenta,
  Venta,
} from '../models/venta.model';

/** Ventas (D10). Sin `ventas.ver_costos` la API omite `costo` y `totalCosto` (decisión 49). */
@Injectable({ providedIn: 'root' })
export class VentaService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/ventas`;

  /** Por defecto, hoy y sin anuladas; el `resumen` es de todo el filtro. */
  listar(filtro: FiltroVentas = {}): Observable<PaginaVentas> {
    return this.http.get<PaginaVentas>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Venta> {
    return this.http.get<Venta>(`${this.url}/${id}`);
  }

  /**
   * 201 si la venta es nueva y **200 si la clave ya estaba guardada** (decisión 208): las dos son una venta
   * guardada, y `repetida` las distingue para avisar. El backend no compara el cuerpo en un reenvío.
   */
  crearResumida(datos: CrearVentaResumida): Observable<ResultadoVenta> {
    return this.http
      .post<Venta>(this.url, datos, { observe: 'response' })
      .pipe(
        map((r) => ({ venta: r.body as Venta, repetida: r.status === 200 })),
      );
  }

  /** 400 si el mes está cerrado, la fecha de la anulación cae en otro mes o ya está anulada. */
  anular(id: number, motivo: string): Observable<Venta> {
    return this.http.post<Venta>(`${this.url}/${id}/anular`, { motivo });
  }
}
