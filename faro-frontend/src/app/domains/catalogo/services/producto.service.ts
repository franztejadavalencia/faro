import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  ActualizarProducto,
  CrearProducto,
  FiltroProductos,
  Producto,
} from '../models/producto.model';

/** Productos del catálogo (D4 y D7). Sin `ver_costos`, la API omite `costoPromedio` y `valor`. */
@Injectable({ providedIn: 'root' })
export class ProductoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/productos`;

  /** Por defecto solo los activos; `q` busca por código o nombre. */
  listar(filtro: FiltroProductos = {}): Observable<Pagina<Producto>> {
    return this.http.get<Pagina<Producto>>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Producto> {
    return this.http.get<Producto>(`${this.url}/${id}`);
  }

  crear(datos: CrearProducto): Observable<Producto> {
    return this.http.post<Producto>(this.url, datos);
  }

  actualizar(id: number, datos: ActualizarProducto): Observable<Producto> {
    return this.http.patch<Producto>(`${this.url}/${id}`, datos);
  }

  desactivar(id: number): Observable<Producto> {
    return this.http.delete<Producto>(`${this.url}/${id}`);
  }

  /** 409 si el código ya lo usa un activo o la línea está desactivada. */
  reactivar(id: number): Observable<Producto> {
    return this.http.post<Producto>(`${this.url}/${id}/reactivar`, {});
  }
}
