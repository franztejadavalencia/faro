/**
 * Códigos de módulo: **copia** de `faro-backend/src/seguridad/permiso/constants/modulos.ts`
 * (F2, decisión 121). Cada ruta con `permisoGuard` declara el suyo en `data.modulo`. Un módulo
 * nuevo se agrega en los dos lados en la misma tarea.
 */
export const MODULOS = {
  POS: 'pos',
  VENTAS: 'ventas',
  COMPRAS: 'compras',
  INVENTARIO: 'inventario',
  AJUSTES_INVENTARIO: 'ajustes_inventario',
  LINEAS: 'lineas',
  PRODUCTOS: 'productos',
  PROVEEDORES: 'proveedores',
  GASTOS: 'gastos',
  PLAN_CUENTAS: 'plan_cuentas',
  LIBRO_DIARIO: 'libro_diario',
  LIBRO_MAYOR: 'libro_mayor',
  CUADRE: 'cuadre',
  CIERRE_MENSUAL: 'cierre_mensual',
  ESTADO_RESULTADOS: 'estado_resultados',
  RANKING: 'ranking',
  DASHBOARD: 'dashboard',
  NEGOCIO: 'negocio',
  CATEGORIAS_GASTO: 'categorias_gasto',
  USUARIOS: 'usuarios',
  ROLES: 'roles',
  BITACORA: 'bitacora',
  NEGOCIOS: 'negocios',
  BITACORA_PLATAFORMA: 'bitacora_plataforma',
} as const;

export type CodigoModulo = (typeof MODULOS)[keyof typeof MODULOS];
