/**
 * Eventos que de verdad aparecen en la bitácora de plataforma (V12, respuesta 4): las acciones del
 * admin (`EVENTOS_DE_ADMIN` del backend), el acceso de quien no tiene negocio y el registro
 * rechazado. Copia a mano: un evento nuevo que falte aquí igual se ve en la lista, solo no se filtra.
 */
export const EVENTOS_PLATAFORMA: readonly string[] = [
  'NEGOCIO_SUSPENDIDO',
  'NEGOCIO_ACTIVADO',
  'CLAVE_RESTABLECIDA',
  'USUARIO_DESBLOQUEADO',
  'RESTABLECIMIENTO_2FA',
  'LOGIN_OK',
  'LOGIN_2FA_PENDIENTE',
  'LOGIN_FALLIDO',
  'BLOQUEO_CUENTA',
  'CAMBIO_CLAVE',
  'CAMBIO_CLAVE_FALLIDO',
  'CONFIGURAR_2FA',
  'ACTIVACION_2FA',
  'VERIFICACION_2FA_FALLIDA',
  'REGISTRO_RECHAZADO',
];
