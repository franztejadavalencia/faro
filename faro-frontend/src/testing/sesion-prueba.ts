// Datos de prueba de los specs (excluido del build por tsconfig.app.json).
import { RespuestaSesion } from '@models/auth/sesion.model';

export function respuestaSesion(
  cambios: Partial<RespuestaSesion> & {
    idUsuario?: number;
    debeCambiarClave?: boolean;
  } = {},
): RespuestaSesion {
  const { idUsuario = 1, debeCambiarClave = false, ...resto } = cambios;
  return {
    estado: 'OK',
    token: `token-${idUsuario}`,
    usuario: {
      id: idUsuario,
      nombre: 'Ana Pérez',
      debeCambiarClave,
      negocio: { id: 10, nombre: 'Tienda Ana' },
      rol: 'Dueño',
    },
    menu: [
      {
        codigo: 'productos',
        nombre: 'Productos',
        route: '/productos',
        icono: 'inventory_2',
      },
    ],
    permisos: [
      { modulo: 'productos', opcion: 'ver' },
      { modulo: 'productos', opcion: 'crear' },
      { modulo: 'ventas', opcion: 'anular' },
    ],
    ...resto,
  };
}
