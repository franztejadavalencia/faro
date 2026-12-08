import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import { Pagina } from '@models/http/pagina.model';
import { toHttpParams } from '@shared/utils/http-params.util';
import {
  ActualizarProveedor,
  CrearProveedor,
  FiltroProveedores,
  PersonaParaProveedor,
  Proveedor,
} from '../models/proveedor.model';

/** Proveedores sobre `persona` (D4, decisiones 43 y 184, spec §4.4). */
@Injectable({ providedIn: 'root' })
export class ProveedorService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/proveedores`;

  /** Por defecto solo los activos; `q` busca por documento o nombre. */
  listar(filtro: FiltroProveedores = {}): Observable<Pagina<Proveedor>> {
    return this.http.get<Pagina<Proveedor>>(this.url, {
      params: toHttpParams(filtro),
    });
  }

  obtener(id: number): Observable<Proveedor> {
    return this.http.get<Proveedor>(`${this.url}/${id}`);
  }

  /** Busca personas del negocio para el alta (máx. 20; requiere `proveedores.crear`). */
  buscarPersonas(q: string): Observable<PersonaParaProveedor[]> {
    return this.http.get<PersonaParaProveedor[]>(`${this.url}/personas`, {
      params: new HttpParams().set('q', q),
    });
  }

  /** 409 si la persona ya es proveedor activo. */
  crear(datos: CrearProveedor): Observable<Proveedor> {
    return this.http.post<Proveedor>(this.url, datos);
  }

  /** 409 si la persona es un usuario del negocio (sus datos se editan en Usuarios). */
  actualizar(id: number, datos: ActualizarProveedor): Observable<Proveedor> {
    return this.http.patch<Proveedor>(`${this.url}/${id}`, datos);
  }

  desactivar(id: number): Observable<Proveedor> {
    return this.http.delete<Proveedor>(`${this.url}/${id}`);
  }

  reactivar(id: number): Observable<Proveedor> {
    return this.http.post<Proveedor>(`${this.url}/${id}/reactivar`, {});
  }
}
