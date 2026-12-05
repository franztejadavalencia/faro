import { Decimal } from 'decimal.js';
import { fechaLegible } from '@common/utils/date.utils';
import {
  esFechaValida,
  mesDe,
  mesLegible,
} from '@plataforma/utils/fechas-periodo';
import { AsientoDescuadradoError } from '../errors/asiento-descuadrado.error';
import type { AsientoConstruido } from '../types/asiento.types';

const CERO = new Decimal(0);

/**
 * Paso 2 de `AsientoService.registrar` (`architecture.md` §8): al menos 2 líneas, un solo lado
 * por línea, montos `> 0` con escala ≤ 2 y Σ debe = Σ haber exacto. Si no, `AsientoDescuadradoError`
 * (500): es un bug del constructor o del documento.
 */
export function validarAsientoConstruido(construido: AsientoConstruido): void {
  const { glosa, lineas } = construido;
  if (lineas.length < 2) {
    throw new AsientoDescuadradoError(
      `El asiento «${glosa}» tiene ${lineas.length} línea(s); necesita al menos 2.`,
    );
  }
  lineas.forEach(({ debe, haber }, i) => {
    const unLado =
      (debe.gt(0) && haber.isZero()) || (haber.gt(0) && debe.isZero());
    if (!unLado) {
      throw new AsientoDescuadradoError(
        `La línea ${i + 1} del asiento «${glosa}» debe tener un solo lado mayor que 0 (debe ${debe.toString()}, haber ${haber.toString()}).`,
      );
    }
    if (debe.decimalPlaces() > 2 || haber.decimalPlaces() > 2) {
      throw new AsientoDescuadradoError(
        `La línea ${i + 1} del asiento «${glosa}» tiene más de 2 decimales.`,
      );
    }
  });
  const debe = lineas.reduce((s, l) => s.plus(l.debe), CERO);
  const haber = lineas.reduce((s, l) => s.plus(l.haber), CERO);
  if (!debe.equals(haber)) {
    throw new AsientoDescuadradoError(
      `El asiento «${glosa}» no cuadra: debe ${debe.toFixed(2)}, haber ${haber.toFixed(2)}.`,
    );
  }
}

/**
 * Fecha de una reversión (decisión 55): no anterior a la del original y en su mismo mes. La
 * calcula quien anula (el máximo con el último movimiento de sus productos; en un gasto, la
 * misma). `null` si sirve; si no, el mensaje del 400.
 */
export function errorDeFechaReversion(
  fecha: string,
  original: { numero: number; fecha: string },
): string | null {
  if (!esFechaValida(fecha)) {
    return 'La fecha de la anulación no es válida (use AAAA-MM-DD).';
  }
  if (fecha < original.fecha) {
    return `La anulación no puede tener una fecha anterior a la del asiento N° ${original.numero} (${fechaLegible(original.fecha)}).`;
  }
  if (fecha.slice(0, 7) !== original.fecha.slice(0, 7)) {
    return (
      `La anulación debe quedar en el mismo mes que el asiento N° ${original.numero} ` +
      `(${mesLegible(mesDe(original.fecha))}), para que el mes del documento y su contabilidad coincidan. ` +
      'Si ya no se puede, corrija el error con un ajuste de inventario.'
    );
  }
  return null;
}
