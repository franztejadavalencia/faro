import { Request } from 'express';

/**
 * Payload del JWT de sesión. Se tipa en `common/` para que el interceptor no
 * importe de `seguridad/` (base-desde-siap.md, regla 1).
 */
export interface PayloadToken {
  idUsuario: number;
  /** `null` para el admin de plataforma. */
  idNegocio: number | null;
  /**
   * `usuario.version_sesion` al firmar. El guard rechaza un token con una
   * versión vieja: así un cambio de clave cierra las demás sesiones.
   */
  versionSesion: number;
}

/** Módulo y opción que pidió `@RequierePermiso`, para la bitácora de actividad. */
export interface PermisoVerificado {
  modulo: string;
  opcion: string;
}

/**
 * Request con el usuario que dejó el guard JWT (`seguridad/auth/guards`), el Nº
 * de solicitud del middleware (decisión 114) y el permiso que pidió
 * `PermisoGuard`, también cuando lo rechaza.
 */
export type RequestConUsuario = Request & {
  usuarioActual?: PayloadToken;
  idSolicitud?: string;
  permisoVerificado?: PermisoVerificado;
};
