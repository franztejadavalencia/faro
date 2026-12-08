import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '@environments/environment';
import {
  ActualizarUsuario,
  CrearUsuario,
  EstadoUsuario,
  Usuario,
} from '../models/usuario.model';

/** Usuarios del negocio (B7, decisión 102). El `idNegocio` lo pone el backend desde la sesión. */
@Injectable({ providedIn: 'root' })
export class UsuarioService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/usuarios`;

  listar(estado: EstadoUsuario = 'ACTIVOS'): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(this.url, {
      params: new HttpParams().set('estado', estado),
    });
  }

  crear(datos: CrearUsuario): Observable<Usuario> {
    return this.http.post<Usuario>(this.url, datos);
  }

  actualizar(id: number, datos: ActualizarUsuario): Observable<Usuario> {
    return this.http.patch<Usuario>(`${this.url}/${id}`, datos);
  }

  /** Deja `debe_cambiar_clave`, sube `version_sesion` (cierra sus sesiones) y limpia el bloqueo. */
  restablecerClave(id: number, claveTemporal: string): Observable<void> {
    return this.http.post<void>(`${this.url}/${id}/restablecer-clave`, {
      claveTemporal,
    });
  }

  desbloquear(id: number): Observable<void> {
    return this.http.post<void>(`${this.url}/${id}/desbloquear`, null);
  }

  /** Baja lógica. */
  darDeBaja(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
