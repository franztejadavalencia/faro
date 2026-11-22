/** Rutas del frontend que usa `core/` (las pantallas las crea F4). */
export const RUTAS = {
  INICIO: '/',
  LOGIN: '/login',
  /** Decisión 124: el texto que ve el usuario, no el de la API (`/auth/cambiar-clave`). */
  CAMBIAR_CONTRASENA: '/cambiar-contrasena',
  ACCESO_DENEGADO: '/acceso-denegado',
} as const;
