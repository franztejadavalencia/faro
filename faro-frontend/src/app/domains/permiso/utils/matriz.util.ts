import { ACCION } from '@shared/constants/accion';
import { ModuloMatriz, Permiso } from '../models/rol.model';

/** Una columna de la matriz: una opción de permiso. */
export interface ColumnaMatriz {
  codigo: string;
  nombre: string;
}

/** Fila de la tabla: el encabezado de un grupo o un módulo. */
export type FilaMatriz =
  { tipo: 'grupo'; nombre: string } | { tipo: 'modulo'; modulo: ModuloMatriz };

export const claveDePar = (modulo: string, opcion: string): string =>
  `${modulo}|${opcion}`;

const ORDEN_OPCIONES: readonly string[] = Object.values(ACCION);

/**
 * Las opciones de la matriz: la unión de las de todos los módulos, en el orden de `ACCION` (ver, crear,
 * editar, eliminar, anular, cerrar, reabrir, ver_costos) y, al final, las que el frontend aún no conoce.
 * Un módulo solo muestra casilla en las que admite.
 */
export function columnasDe(modulos: readonly ModuloMatriz[]): ColumnaMatriz[] {
  const porCodigo = new Map<string, string>();
  for (const m of modulos) {
    for (const o of m.opciones) {
      if (!porCodigo.has(o.codigo)) porCodigo.set(o.codigo, o.nombre);
    }
  }
  const indice = (codigo: string): number => {
    const i = ORDEN_OPCIONES.indexOf(codigo);
    return i === -1 ? ORDEN_OPCIONES.length : i;
  };
  return [...porCodigo.entries()]
    .map(([codigo, nombre]) => ({ codigo, nombre }))
    .sort((a, b) => indice(a.codigo) - indice(b.codigo));
}

/**
 * Filas de la tabla: un encabezado cada vez que cambia el grupo (el backend ya entrega los módulos
 * agrupados y en orden de menú); un módulo de nivel superior (`grupo` nulo) va sin encabezado.
 */
export function filasDe(modulos: readonly ModuloMatriz[]): FilaMatriz[] {
  const filas: FilaMatriz[] = [];
  let grupoActual: string | null = null;
  for (const modulo of modulos) {
    if (modulo.grupo !== grupoActual && modulo.grupo) {
      filas.push({ tipo: 'grupo', nombre: modulo.grupo });
    }
    grupoActual = modulo.grupo;
    filas.push({ tipo: 'modulo', modulo });
  }
  return filas;
}

/** Los pares activos de la matriz, como claves `modulo|opcion`. */
export function paresActivos(modulos: readonly ModuloMatriz[]): Set<string> {
  const pares = new Set<string>();
  for (const m of modulos) {
    for (const o of m.opciones) {
      if (o.activo) pares.add(claveDePar(m.codigo, o.codigo));
    }
  }
  return pares;
}

/** Cuerpo del `PUT`: el conjunto completo, en orden estable (módulo y opción). */
export function permisosDeClaves(claves: ReadonlySet<string>): Permiso[] {
  return [...claves].sort().map((clave) => {
    const [modulo, opcion] = clave.split('|');
    return { modulo, opcion };
  });
}

export function mismosPares(
  a: ReadonlySet<string>,
  b: ReadonlySet<string>,
): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
