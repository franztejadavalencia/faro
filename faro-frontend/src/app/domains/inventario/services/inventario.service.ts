import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  FiltroKardex,
  FiltroStock,
  Kardex,
  StockValorado,
} from '../models/inventario.model';

/** Stock valorado y kardex (D8). Sin `inventario.ver_costos` la API omite costos y valores. */
@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/inventario`;

  stock(filtro: FiltroStock = {}): Observable<StockValorado> {
    return this.http.get<StockValorado>(`${this.url}/stock`, {
      params: toHttpParams(filtro),
    });
  }

  /** 404 si el producto no existe. Sin `desde` y `hasta` el backend usa el mes en curso. */
  kardex(idProducto: number, filtro: FiltroKardex = {}): Observable<Kardex> {
    return this.http.get<Kardex>(`${this.url}/kardex/${idProducto}`, {
      params: toHttpParams(filtro),
    });
  }
}
