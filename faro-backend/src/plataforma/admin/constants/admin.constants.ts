import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';

/**
 * Lista **cerrada** de las acciones del admin sobre un negocio que la bitácora de plataforma
 * muestra además de las filas sin negocio (D16, respuesta 1). Se filtra por esta lista **y** por
 * autor de plataforma (`usuario.id_negocio IS NULL`), nunca solo por autor: un evento comercial
 * (cierre, anulación, régimen) no entra aunque lo hubiera escrito un usuario sin negocio.
 */
export const EVENTOS_DE_ADMIN = [
  EVENTOS_BITACORA.NEGOCIO_SUSPENDIDO,
  EVENTOS_BITACORA.NEGOCIO_ACTIVADO,
  EVENTOS_BITACORA.CLAVE_RESTABLECIDA,
  EVENTOS_BITACORA.USUARIO_DESBLOQUEADO,
  EVENTOS_BITACORA.RESTABLECIMIENTO_2FA,
] as const;

/** Largo de la clave temporal que genera el sistema: 12 caracteres hex (48 bits). */
export const BYTES_CLAVE_TEMPORAL = 6;
