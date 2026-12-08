/** Rutas del frontend que usa `core/` (las pantallas las crea F4). */
export const RUTAS = {
  INICIO: '/',
  LOGIN: '/login',
  /** Registro autoservicio (V1a), público. */
  REGISTRO: '/registro',
  /** Decisión 124: el texto que ve el usuario, no el de la API (`/auth/cambiar-clave`). */
  CAMBIAR_CONTRASENA: '/cambiar-contrasena',
  ACCESO_DENEGADO: '/acceso-denegado',
  /** 2FA del dueño (F6c, sin módulo de permisos: `@SoloAutenticado` en el backend). */
  CUENTA_SEGURIDAD: '/cuenta/seguridad',
} as const;
