import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import {
  ActualizarRol,
  CrearRol,
  MatrizRol,
  Permiso,
  Rol,
} from '../models/rol.model';

/** Roles del negocio y su matriz de permisos (B6, decisiones 44, 45 y 99). */
@Injectable({ providedIn: 'root' })
export class RolService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/roles`;

  listar(): Observable<Rol[]> {
    return this.http.get<Rol[]>(this.url);
  }

  /** Nace sin permisos. */
  crear(datos: CrearRol): Observable<Rol> {
    return this.http.post<Rol>(this.url, datos);
  }

  actualizar(id: number, datos: ActualizarRol): Observable<Rol> {
    return this.http.patch<Rol>(`${this.url}/${id}`, datos);
  }

  /** Baja lógica; 409 con usuarios activos o si es el rol fijo. */
  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  matriz(id: number): Observable<MatrizRol> {
    return this.http.get<MatrizRol>(`${this.url}/${id}/permisos`);
  }

  /** El conjunto **completo** de pares activos (no un diff); responde la matriz ya guardada. */
  guardarPermisos(id: number, permisos: Permiso[]): Observable<MatrizRol> {
    return this.http.put<MatrizRol>(`${this.url}/${id}/permisos`, { permisos });
  }
}
