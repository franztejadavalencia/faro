/**
 * Etiquetas en español de los eventos de la bitácora (F6, respuesta 6). Es una **copia a mano** de
 * `EVENTOS_BITACORA` del backend: un evento nuevo que falte aquí se ve con su código, nunca roto. Se
 * compara a mano con el backend al cerrar F6 y cada vez que una tarea agrega un evento.
 */
export const ETIQUETAS_EVENTOS: Readonly<Record<string, string>> = {
  LOGIN_OK: 'Inicio de sesión',
  LOGIN_2FA_PENDIENTE: 'Verificación en dos pasos pendiente',
  LOGIN_FALLIDO: 'Inicio de sesión fallido',
  BLOQUEO_CUENTA: 'Cuenta bloqueada',
  CAMBIO_CLAVE: 'Cambio de contraseña',
  CAMBIO_CLAVE_FALLIDO: 'Cambio de contraseña fallido',
  CONFIGURAR_2FA: 'Configuración de la verificación en dos pasos',
  ACTIVACION_2FA: 'Verificación en dos pasos activada',
  VERIFICACION_2FA_FALLIDA: 'Verificación en dos pasos fallida',
  CAMBIO_PERMISOS: 'Cambio de permisos',
  DESACTIVACION_2FA: 'Verificación en dos pasos desactivada',
  CODIGOS_RESPALDO_REGENERADOS: 'Códigos de respaldo regenerados',
  USUARIO_CREADO: 'Usuario creado',
  USUARIO_ACTUALIZADO: 'Usuario actualizado',
  USUARIO_DESACTIVADO: 'Usuario dado de baja',
  CLAVE_RESTABLECIDA: 'Clave restablecida',
  USUARIO_DESBLOQUEADO: 'Usuario desbloqueado',
  ROL_CREADO: 'Rol creado',
  ROL_ACTUALIZADO: 'Rol actualizado',
  ROL_ELIMINADO: 'Rol eliminado',
  NEGOCIO_REGISTRADO: 'Negocio registrado',
  REGISTRO_RECHAZADO: 'Registro rechazado',
  CAMBIO_REGIMEN: 'Cambio de régimen tributario',
  ANULACION_DOCUMENTO: 'Anulación de documento',
  CIERRE_MES: 'Cierre de mes',
  REAPERTURA_MES: 'Reapertura de mes',
  NEGOCIO_SUSPENDIDO: 'Negocio suspendido',
  NEGOCIO_ACTIVADO: 'Negocio activado',
  RESTABLECIMIENTO_2FA: 'Verificación en dos pasos restablecida',
};

/** La etiqueta del evento, o su código si todavía no tiene una. */
export function etiquetaDeEvento(codigo: string): string {
  return ETIQUETAS_EVENTOS[codigo] || codigo;
}
