import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { CategoriaGasto } from '../models/categoria-gasto.model';

/** Categorías de gasto indirecto con su subcuenta `5.2.1.NN` (D2, decisión 162). */
@Injectable({ providedIn: 'root' })
export class CategoriaGastoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/categorias-gasto`;

  /** Por defecto solo las activas. */
  listar(incluirInactivas = false): Observable<CategoriaGasto[]> {
    const params = incluirInactivas
      ? new HttpParams().set('incluirInactivas', 'true')
      : undefined;
    return this.http.get<CategoriaGasto[]>(this.url, { params });
  }

  /** Crea la categoría y su subcuenta; 409 con un nombre repetido o con 99 subcuentas. */
  crear(nombre: string): Observable<CategoriaGasto> {
    return this.http.post<CategoriaGasto>(this.url, { nombre });
  }

  /** Renombra la categoría y su subcuenta. */
  renombrar(id: number, nombre: string): Observable<CategoriaGasto> {
    return this.http.patch<CategoriaGasto>(`${this.url}/${id}`, { nombre });
  }

  desactivar(id: number): Observable<CategoriaGasto> {
    return this.http.delete<CategoriaGasto>(`${this.url}/${id}`);
  }

  /** 409 si ya hay una activa con ese nombre. */
  reactivar(id: number): Observable<CategoriaGasto> {
    return this.http.post<CategoriaGasto>(`${this.url}/${id}/reactivar`, {});
  }
}
