import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

import { environment } from '@environments/environment';
import {
  RespuestaConfigurar2fa,
  RespuestaSesion,
} from '@models/auth/sesion.model';
import { SessionService } from '@services/auth/session.service';
import {
  EstadoCuenta2fa,
  RespuestaActivacion2fa,
  RespuestaCodigosRespaldo,
} from '../models/cuenta-2fa.model';

/**
 * 2FA del dueño con sesión (`/api/cuenta/2fa`, B7, decisiones 97 y 103): solo el Dueño (403 al resto).
 * Tocar el segundo factor pide reautenticar: configurar, la clave; desactivar y regenerar, clave y código.
 *
 * **Activar y desactivar suben `version_sesion`** (decisión 87) y responden la sesión nueva: el servicio la
 * guarda con `SessionService.guardar` **antes** de entregar la respuesta (los códigos de respaldo) a quien
 * llama. Si no, el siguiente pedido llevaría el token viejo, recibiría 401 y el interceptor cerraría la
 * sesión con los códigos todavía sin guardar (revisión de F5).
 */
@Injectable({ providedIn: 'root' })
export class Cuenta2faService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly url = `${environment.apiUrl}/cuenta/2fa`;

  estado(): Observable<EstadoCuenta2fa> {
    return this.http.get<EstadoCuenta2fa>(this.url);
  }

  /** Pide la clave actual; genera el secreto pendiente y devuelve el QR. */
  configurar(clave: string): Observable<RespuestaConfigurar2fa> {
    return this.http.post<RespuestaConfigurar2fa>(`${this.url}/configurar`, {
      clave,
    });
  }

  /** El primer código la activa. La sesión nueva se guarda antes de emitir los códigos. */
  activar(codigo: string): Observable<RespuestaActivacion2fa> {
    return this.http
      .post<RespuestaActivacion2fa>(`${this.url}/activar`, { codigo })
      .pipe(tap((respuesta) => this.session.guardar(respuesta)));
  }

  /** Clave y código (de la app o de respaldo). La sesión nueva se guarda antes de emitir. */
  desactivar(clave: string, codigo: string): Observable<RespuestaSesion> {
    return this.http
      .post<RespuestaSesion>(`${this.url}/desactivar`, { clave, codigo })
      .pipe(tap((respuesta) => this.session.guardar(respuesta)));
  }

  /** Reemplaza los códigos por 10 nuevos; no sube la versión de la sesión. */
  regenerarCodigos(clave: string, codigo: string): Observable<string[]> {
    return this.http
      .post<RespuestaCodigosRespaldo>(`${this.url}/codigos-respaldo`, {
        clave,
        codigo,
      })
      .pipe(map((respuesta) => respuesta.codigosRespaldo));
  }
}
