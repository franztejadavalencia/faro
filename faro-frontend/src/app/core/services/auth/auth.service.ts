import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap, throwError } from 'rxjs';

import { environment } from '@environments/environment';
import {
  Estado2fa,
  RespuestaConfigurar2fa,
  RespuestaLogin,
  RespuestaSesion,
  RespuestaVerificar2fa,
  SesionActual,
} from '@models/auth/sesion.model';
import { SessionService } from '@services/auth/session.service';

/**
 * Login con `estado` (decisión 95), 2FA con el token temporal, cambio de clave y refresco de la
 * sesión (`architecture.md` §11). El token temporal vive **solo en memoria** (decisión 123): si se
 * recarga la página durante la 2FA, se vuelve al login.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = environment.apiUrl;
  private readonly http = inject(HttpClient);
  private readonly sessionService = inject(SessionService);
  private tokenTemporal: string | null = null;
  private readonly estado2faSignal = signal<Estado2fa | null>(null);

  /** Paso de 2FA pendiente tras la clave correcta; `null` si no hay. */
  readonly estado2fa = this.estado2faSignal.asReadonly();

  login(usuario: string, clave: string): Observable<RespuestaLogin> {
    return this.http
      .post<RespuestaLogin>(`${this.apiUrl}/auth/login`, { usuario, clave })
      .pipe(
        tap((respuesta) => {
          if (respuesta.estado === 'OK') {
            this.olvidar2fa();
            this.sessionService.guardar(respuesta);
          } else {
            // Ninguna sesión anterior convive con un login a medias.
            this.sessionService.limpiar();
            this.tokenTemporal = respuesta.tokenTemporal;
            this.estado2faSignal.set(respuesta.estado);
          }
        }),
      );
  }

  /** `POST /auth/2fa/configurar`: QR y clave manual (enrolamiento del admin). */
  configurar2fa(): Observable<RespuestaConfigurar2fa> {
    const headers = this.cabecera2fa();
    if (!headers) return this.sin2faPendiente();
    return this.http.post<RespuestaConfigurar2fa>(
      `${this.apiUrl}/auth/2fa/configurar`,
      null,
      {
        headers,
      },
    );
  }

  /** `POST /auth/2fa/verificar` con un código TOTP o de respaldo: abre la sesión. */
  verificar2fa(codigo: string): Observable<RespuestaVerificar2fa> {
    const headers = this.cabecera2fa();
    if (!headers) return this.sin2faPendiente();
    return this.http
      .post<RespuestaVerificar2fa>(
        `${this.apiUrl}/auth/2fa/verificar`,
        { codigo },
        { headers },
      )
      .pipe(
        tap((respuesta) => {
          this.olvidar2fa();
          this.sessionService.guardar(respuesta);
        }),
      );
  }

  /** `POST /auth/cambiar-clave`: responde la sesión con un token nuevo. */
  cambiarClave(
    claveActual: string,
    claveNueva: string,
  ): Observable<RespuestaSesion> {
    return this.http
      .post<RespuestaSesion>(`${this.apiUrl}/auth/cambiar-clave`, {
        claveActual,
        claveNueva,
      })
      .pipe(tap((respuesta) => this.sessionService.guardar(respuesta)));
  }

  /** `GET /auth/sesion`: menú y permisos de ahora, sin token nuevo. */
  refrescarSesion(): Observable<SesionActual> {
    return this.http
      .get<SesionActual>(`${this.apiUrl}/auth/sesion`)
      .pipe(tap((actual) => this.sessionService.actualizar(actual)));
  }

  /** No hay ruta de cierre en la API (§11): se borra la sesión del navegador. */
  cerrarSesion(): void {
    this.olvidar2fa();
    this.sessionService.limpiar();
  }

  private cabecera2fa(): HttpHeaders | null {
    return this.tokenTemporal
      ? new HttpHeaders({ Authorization: `Bearer ${this.tokenTemporal}` })
      : null;
  }

  private olvidar2fa(): void {
    this.tokenTemporal = null;
    this.estado2faSignal.set(null);
  }

  private sin2faPendiente(): Observable<never> {
    return throwError(
      () => new Error('No hay un inicio de sesión con 2FA pendiente.'),
    );
  }
}
