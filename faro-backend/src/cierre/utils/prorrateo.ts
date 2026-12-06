import { Decimal } from 'decimal.js';
import { errorDePorcentajes } from '@catalogo/utils/porcentajes-prorrateo';
import { repartirPorMayorResto } from '@contabilidad/utils/impuestos';
import type { CriterioProrrateo } from '@plataforma/constants/plataforma.constants';

/**
 * Prorrateo de los gastos indirectos del mes (spec §5.4; decisiones 143, 173, 175, 216 y 217),
 * puro. Cada reparto va a 2 decimales con **mayor resto**: Σ G_i + sin asignar = G exacto.
 *
 * - `PORCENTAJE_VENTAS`: por VN_i; `UNIDADES`: por unidades vendidas.
 * - `MANUAL_LINEA`: G × % de cada línea y, dentro de la línea, por VN_i.
 * - Los productos sin ventas (peso 0) no reciben gasto. Si nadie vendió, todo G queda sin
 *   asignar; con `MANUAL_LINEA`, la parte de una línea sin ventas o sin productos también
 *   (decisión 217).
 */

const CERO = new Decimal(0);

export interface ProductoAProrratear {
  idProducto: number;
  idLinea: number;
  ventaNeta: Decimal;
  unidades: Decimal;
}

export interface PorcentajeVigente {
  idLinea: number;
  porcentaje: Decimal;
}

export interface Prorrateo {
  /** G_i de cada producto (0 si no recibe). */
  asignado: Map<number, Decimal>;
  sinAsignar: Decimal;
}

/** El motivo por el que no se puede prorratear con este criterio, o `null` (decisión 143). */
export function errorDeProrrateo(
  criterio: CriterioProrrateo,
  porcentajes: readonly PorcentajeVigente[],
): string | null {
  if (criterio !== 'MANUAL_LINEA') return null;
  const error = errorDePorcentajes(porcentajes);
  return error
    ? `El prorrateo manual por línea no está completo: ${error}`
    : null;
}

/**
 * Reparte `total` entre `pesos` por mayor resto. Sin peso (Σ = 0) no reparte nada: devuelve
 * `null` y quien llama deja el total sin asignar. Un peso negativo es un bug (500).
 */
function repartir(total: Decimal, pesos: readonly Decimal[]): Decimal[] | null {
  const suma = pesos.reduce((s, p) => s.plus(p), CERO);
  if (!suma.gt(0)) return null;
  return repartirPorMayorResto(
    pesos.map((p) => total.times(p).div(suma)),
    total,
  );
}

export function prorratear(entrada: {
  gasto: Decimal;
  criterio: CriterioProrrateo;
  productos: readonly ProductoAProrratear[];
  porcentajes: readonly PorcentajeVigente[];
}): Prorrateo {
  const { gasto, criterio, productos } = entrada;
  if (gasto.isNegative() || gasto.decimalPlaces() > 2) {
    throw new Error(`G no válido para prorratear: ${gasto.toString()}.`);
  }
  const asignado = new Map(productos.map((p) => [p.idProducto, CERO]));
  const asignar = (grupo: readonly ProductoAProrratear[], partes: Decimal[]) =>
    grupo.forEach((p, i) =>
      asignado.set(p.idProducto, asignado.get(p.idProducto)!.plus(partes[i])),
    );

  if (criterio !== 'MANUAL_LINEA') {
    const peso = (p: ProductoAProrratear) =>
      criterio === 'UNIDADES' ? p.unidades : p.ventaNeta;
    const partes = repartir(gasto, productos.map(peso));
    if (!partes) return { asignado, sinAsignar: gasto };
    asignar(productos, partes);
    return { asignado, sinAsignar: CERO };
  }

  const error = errorDeProrrateo(criterio, entrada.porcentajes);
  if (error) throw new Error(error);
  const porLinea = repartir(
    gasto,
    entrada.porcentajes.map((p) => p.porcentaje),
  )!;
  let sinAsignar = CERO;
  entrada.porcentajes.forEach(({ idLinea }, i) => {
    const deLaLinea = productos.filter((p) => p.idLinea === idLinea);
    const partes = repartir(
      porLinea[i],
      deLaLinea.map((p) => p.ventaNeta),
    );
    if (partes) asignar(deLaLinea, partes);
    else sinAsignar = sinAsignar.plus(porLinea[i]);
  });
  return { asignado, sinAsignar };
}
