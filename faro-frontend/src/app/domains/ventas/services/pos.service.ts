import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '@environments/environment';
import {
  Comprobante,
  CrearVentaPos,
  ResultadoVentaPos,
} from '../models/pos.model';

/** El POS (D10): la venta de hoy con el precio del catálogo y su comprobante interno. */
@Injectable({ providedIn: 'root' })
export class PosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/pos/ventas`;

  /**
   * 201 si la venta es nueva y **200 si la clave ya estaba guardada** (decisión 119): las dos son una venta
   * guardada, y `repetida` las distingue para avisar. El backend no compara el carrito en un reenvío.
   */
  crearVenta(datos: CrearVentaPos): Observable<ResultadoVentaPos> {
    return this.http
      .post<Comprobante>(this.url, datos, { observe: 'response' })
      .pipe(
        map((r) => ({
          comprobante: r.body as Comprobante,
          repetida: r.status === 200,
        })),
      );
  }

  /** Para reimprimir; 404 si la venta no es del POS o no existe. */
  comprobante(id: number): Observable<Comprobante> {
    return this.http.get<Comprobante>(`${this.url}/${id}`);
  }
}
