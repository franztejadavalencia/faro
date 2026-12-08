import {
  indiceDeMes,
  mesActualEnLaPaz,
  mesDeIndice,
  mesDeTexto,
  OpcionMes,
  opcionDeMes,
} from '@shared/utils/mes.util';
import { MesDelCierre } from '../../cierre/models/cierre.model';

/** El último mes `CERRADO` de la lista del cierre (`AAAA-MM`), o `null` si no hay ninguno. */
export function ultimoMesCerrado(
  meses: readonly MesDelCierre[],
): string | null {
  const cerrados = meses
    .filter((m) => m.estado === 'CERRADO')
    .map((m) => m.mes)
    .sort();
  return cerrados.at(-1) ?? null;
}

export interface ReglasMesesRegimen {
  /** `fechaDesde` del cambio más reciente del historial (`AAAA-MM-DD`). */
  ultimaFechaDesde: string;
  /**
   * Último mes cerrado (`AAAA-MM`). `null` = no hay ninguno **o no se pudo leer** (sin
   * `cierre_mensual.ver`): el backend decide.
   */
  ultimoCerrado: string | null;
  ahora?: Date;
}

/**
 * Los meses que el backend aceptaría para que rija un nuevo régimen (decisión 161): día 1 de un mes
 * **posterior** al último cambio y al último cerrado, y no posterior al actual (La Paz). Del actual hacia
 * atrás: el primero es el más probable. Vacía si el mes en curso ya tiene un cambio.
 */
export function mesesParaCambiarRegimen(r: ReglasMesesRegimen): OpcionMes[] {
  const actual = indiceDeMes(mesActualEnLaPaz(r.ahora));
  const ultimo = mesDeTexto(r.ultimaFechaDesde);
  const cerrado = r.ultimoCerrado ? mesDeTexto(r.ultimoCerrado) : null;
  const piso = Math.max(
    ultimo ? indiceDeMes(ultimo) : -Infinity,
    cerrado ? indiceDeMes(cerrado) : -Infinity,
  );
  const meses: OpcionMes[] = [];
  for (let i = actual; i > piso; i--) meses.push(opcionDeMes(mesDeIndice(i)));
  return meses;
}
