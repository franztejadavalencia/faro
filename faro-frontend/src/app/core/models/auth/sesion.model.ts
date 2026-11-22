/**
 * Espejo de `faro-backend/src/seguridad/auth/dto/respuesta-login.dto.ts` (`architecture.md` §11).
 * Reemplaza el `response-login.ts` de SIAP: el contrato es otro.
 */

export interface NegocioSesion {
  id: number;
  nombre: string;
}

export interface UsuarioSesion {
  id: number;
  /** `nombreCompleto(persona)`. */
  nombre: string;
  /** Con `true`, solo sirve "Cambiar contraseña" (decisión 48). */
  debeCambiarClave: boolean;
  /** `null` para el admin de plataforma. */
  negocio: NegocioSesion | null;
  rol: string | null;
}

/** Permiso activo del rol: códigos de módulo y opción (`MODULOS`, `ACCION`). */
export interface PermisoSesion {
  modulo: string;
  opcion: string;
}

/** Nodo del menú: un grupo (con `hijos`, sin `route`) o un módulo. */
export interface ItemMenu {
  codigo: string;
  nombre: string;
  route: string | null;
  /** Nombre de Material Symbols. */
  icono: string;
  hijos?: ItemMenu[];
}

/** Cuerpo de `GET /api/auth/sesion`: lo que cambia con el rol. */
export interface SesionActual {
  usuario: UsuarioSesion;
  menu: ItemMenu[];
  permisos: PermisoSesion[];
}

/** Sesión abierta (`estado: 'OK'`). */
export interface RespuestaSesion extends SesionActual {
  estado: 'OK';
  token: string;
}

/** Sesión guardada en el navegador (`faro.sesion`). */
export interface Sesion extends SesionActual {
  token: string;
}

export type Estado2fa = 'CONFIGURAR_2FA' | 'VERIFICAR_2FA';

/** Clave correcta con la 2FA pendiente: solo el token temporal (5 min, `/auth/2fa/*`). */
export interface RespuestaDosFactores {
  estado: Estado2fa;
  tokenTemporal: string;
}

/** Respuesta del login: unión discriminada por `estado` (decisión 95). */
export type RespuestaLogin = RespuestaSesion | RespuestaDosFactores;

/** `POST /api/auth/2fa/configurar`. */
export interface RespuestaConfigurar2fa {
  /** PNG en data URL. */
  qr: string;
  uri: string;
  claveManual: string;
}

/** `POST /api/auth/2fa/verificar`: la sesión, y los códigos de respaldo al activar. */
export interface RespuestaVerificar2fa extends RespuestaSesion {
  codigosRespaldo?: string[];
}
