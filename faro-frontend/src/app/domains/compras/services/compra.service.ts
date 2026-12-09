import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  Compra,
  CompraResumen,
  CrearCompra,
  FiltroCompras,
  ResultadoCompra,
} from '../models/compra.model';

/** Compras (D9). Sin `compras.ver_costos` la API omite todos los montos (decisión 205). */
@Injectable({ providedIn: 'root' })
export class CompraService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/compras`;

  /** Por defecto el mes en curso y sin anuladas. */
  listar(filtro: FiltroCompras = {}): Observable<Pagina<CompraResumen>> {
    return this.http.get<Pagina<CompraResumen>>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Compra> {
    return this.http.get<Compra>(`${this.url}/${id}`);
  }

  /**
   * 201 si la compra es nueva y **200 si la clave ya estaba guardada** (decisión 212): las dos son una compra
   * guardada, y `repetida` las distingue para avisar. El backend no compara el cuerpo en un reenvío.
   */
  crear(datos: CrearCompra): Observable<ResultadoCompra> {
    return this.http
      .post<Compra>(this.url, datos, { observe: 'response' })
      .pipe(
        map((r) => ({ compra: r.body as Compra, repetida: r.status === 200 })),
      );
  }

  /** 400 si el mes está cerrado, hay salidas posteriores de esos productos o ya está anulada. */
  anular(id: number, motivo: string): Observable<Compra> {
    return this.http.post<Compra>(`${this.url}/${id}/anular`, { motivo });
  }
}
