import {
  indiceDeMes,
  mesActualEnLaPaz,
  mesDeIndice,
  OpcionMes,
  opcionDeMes,
} from '@shared/utils/mes.util';

export type MesDeInicio = OpcionMes;
export { mesActualEnLaPaz };

const MESES = 13;

/**
 * Los 13 meses que acepta el registro (decisión 59): del actual hacia atrás, hasta hace 12 meses. El
 * primero es el actual, el valor por defecto. Siempre el día 1, así que no hay fecha inválida que elegir.
 */
export function mesesDeInicio(ahora: Date = new Date()): MesDeInicio[] {
  const actual = indiceDeMes(mesActualEnLaPaz(ahora));
  return Array.from({ length: MESES }, (_, atras) =>
    opcionDeMes(mesDeIndice(actual - atras)),
  );
}
