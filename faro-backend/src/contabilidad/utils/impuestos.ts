import { Decimal } from 'decimal.js';
import { redondearMonto } from '@common/utils/math.utils';

/**
 * Desglose de IVA e IT de un documento (`architecture.md` §8, decisiones 172, 173 y 192). Puro y
 * con `Decimal`: D9 a D11 lo usan para llenar el desglose del documento y los constructores de
 * asientos lo reciben ya hecho.
 */

const CERO = new Decimal(0);
const CENTAVO = new Decimal('0.01');

export type OperacionConImpuestos = 'COMPRA' | 'VENTA' | 'GASTO';

export interface Tasas {
  iva: Decimal;
  it: Decimal;
}

/** Lo que el desglose lee de `regimen_tributario` (las tasas son parámetros, spec §5.1). */
export interface TasasDelRegimen {
  tasaIva: Decimal;
  tasaIt: Decimal;
}

/**
 * Tasas de un documento. La venta usa las dos del régimen (el Simplificado tiene 0 por
 * `ck_regimen_tributario_sin_factura`). La compra y el gasto llevan IVA solo con factura y nunca
 * IT (spec §5.1).
 */
export function tasasDelDocumento(
  operacion: OperacionConImpuestos,
  regimen: TasasDelRegimen,
  conFactura = false,
): Tasas {
  if (operacion === 'VENTA') {
    return {
      iva: new Decimal(regimen.tasaIva),
      it: new Decimal(regimen.tasaIt),
    };
  }
  return { iva: conFactura ? new Decimal(regimen.tasaIva) : CERO, it: CERO };
}

/**
 * Reparte `total` (en centavos exactos) entre las líneas por **mayor resto** (decisión 173): cada
 * línea recibe su valor exacto truncado a 2 decimales y los centavos que faltan van, de a uno, a
 * las de mayor fracción; a igual fracción, gana el orden de la línea. `puedeRecibir(i)` deja
 * saltar una línea: su centavo pasa a la siguiente en ese orden (decisión 192). Ninguna línea se
 * aparta más de 1 centavo de su valor exacto.
 *
 * Lanza `Error` si los exactos son negativos, si `total` no se puede repartir así (no está entre
 * Σ truncados y Σ truncados + 1 centavo por línea) o si no hay a quién dar un centavo: son bugs
 * del llamador.
 */
export function repartirPorMayorResto(
  exactos: readonly Decimal[],
  total: Decimal,
  puedeRecibir: (indice: number, actual: Decimal) => boolean = () => true,
): Decimal[] {
  if (exactos.some((e) => e.isNegative())) {
    throw new Error('El mayor resto no reparte valores negativos.');
  }
  if (total.decimalPlaces() > 2) {
    throw new Error(
      `El total a repartir (${total.toString()}) tiene más de 2 decimales.`,
    );
  }
  const repartido = exactos.map((e) =>
    e.toDecimalPlaces(2, Decimal.ROUND_DOWN),
  );
  const suma = repartido.reduce((s, v) => s.plus(v), CERO);
  let faltan = total.minus(suma).div(CENTAVO).toNumber();
  if (faltan < 0 || faltan > exactos.length) {
    throw new Error(
      `No se puede repartir ${total.toFixed(2)} entre ${exactos.length} líneas que suman ${suma.toFixed(2)} truncadas.`,
    );
  }
  const orden = exactos
    .map((exacto, indice) => ({
      indice,
      fraccion: exacto.minus(repartido[indice]),
    }))
    .sort((x, y) => y.fraccion.comparedTo(x.fraccion) || x.indice - y.indice);
  for (const { indice } of orden) {
    if (faltan === 0) break;
    if (!puedeRecibir(indice, repartido[indice])) continue;
    repartido[indice] = repartido[indice].plus(CENTAVO);
    faltan--;
  }
  if (faltan > 0) {
    throw new Error(
      `Quedaron ${faltan} centavos sin línea que los pueda recibir.`,
    );
  }
  return repartido;
}

export interface LineaADesglosar {
  bruto: Decimal;
  descuento: Decimal;
}

export interface LineaDesglosada {
  bruto: Decimal;
  descuento: Decimal;
  iva: Decimal;
  it: Decimal;
  /** `bruto − descuento − iva − it`, nunca negativo (decisión 192). */
  neto: Decimal;
}

export interface Desglose {
  lineas: LineaDesglosada[];
  totalBruto: Decimal;
  totalDescuento: Decimal;
  totalIva: Decimal;
  totalIt: Decimal;
  totalNeto: Decimal;
}

const sumar = (valores: readonly Decimal[]): Decimal =>
  valores.reduce((s, v) => s.plus(v), CERO);

/**
 * IVA, IT y neto de cada línea y del documento. La base es `bruto − descuento`: el impuesto está
 * incluido en el precio (spec §5.1: compra con factura, costo = monto × 0,87).
 *
 * 1. El IVA y el IT se redondean **sobre el total** (`redondearMonto`).
 * 2. Se reparten por mayor resto: primero el IVA y después el IT.
 * 3. Una línea a la que un centavo dejaría `iva + it > base` se salta y el centavo pasa a la
 *    siguiente (decisión 192): el neto nunca es negativo.
 */
export function desglosarImpuestos(
  lineas: readonly LineaADesglosar[],
  tasas: Tasas,
): Desglose {
  const bases = lineas.map(({ bruto, descuento }, i) => {
    if (bruto.decimalPlaces() > 2 || descuento.decimalPlaces() > 2) {
      throw new Error(`La línea ${i + 1} tiene montos con más de 2 decimales.`);
    }
    const base = bruto.minus(descuento);
    if (descuento.isNegative() || base.isNegative()) {
      throw new Error(
        `La línea ${i + 1} tiene un descuento negativo o mayor que el bruto.`,
      );
    }
    return base;
  });
  const totalBase = sumar(bases);

  const repartir = (tasa: Decimal, otro: readonly Decimal[]): Decimal[] =>
    repartirPorMayorResto(
      bases.map((b) => b.times(tasa)),
      redondearMonto(totalBase.times(tasa)),
      (i, actual) => actual.plus(CENTAVO).plus(otro[i]).lte(bases[i]),
    );
  const ivas = repartir(
    tasas.iva,
    bases.map(() => CERO),
  );
  const its = repartir(tasas.it, ivas);

  const desglosadas = lineas.map(({ bruto, descuento }, i) => ({
    bruto,
    descuento,
    iva: ivas[i],
    it: its[i],
    neto: bases[i].minus(ivas[i]).minus(its[i]),
  }));
  return {
    lineas: desglosadas,
    totalBruto: sumar(lineas.map((l) => l.bruto)),
    totalDescuento: sumar(lineas.map((l) => l.descuento)),
    totalIva: sumar(ivas),
    totalIt: sumar(its),
    totalNeto: sumar(desglosadas.map((l) => l.neto)),
  };
}
