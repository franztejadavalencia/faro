/** Códigos de opción de permiso de FARO (decisión 49; backend `OPCIONES`). */
export const ACCION = {
  VER: 'ver',
  CREAR: 'crear',
  EDITAR: 'editar',
  ELIMINAR: 'eliminar',
  ANULAR: 'anular',
  CERRAR: 'cerrar',
  REABRIR: 'reabrir',
  VER_COSTOS: 'ver_costos',
} as const;

export type ACCION = (typeof ACCION)[keyof typeof ACCION];
