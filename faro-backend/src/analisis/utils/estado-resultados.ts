import { Decimal } from 'decimal.js';

/**
 * Armado puro del estado de resultados de un mes (spec §5.3 a §5.5, D14): por producto, por línea
 * (la suma de sus productos) y los totales del negocio. Todo con `Decimal`.
 */

const CERO = new Decimal(0);

export type Resultado = 'GANA' | 'PIERDE' | 'NEUTRO';

/** Gana si UN > 0, pierde si UN < 0 (spec §5.5). */
export const resultadoDe = (utilidad: Decimal): Resultado =>
  utilidad.gt(0) ? 'GANA' : utilidad.lt(0) ? 'PIERDE' : 'NEUTRO';

/** MC% = MC / VN; `null` sin ventas. */
export const porcentajeDe = (mc: Decimal, vn: Decimal): Decimal | null =>
  vn.isZero() ? null : mc.div(vn).times(100).toDecimalPlaces(2);

/** Una fila por producto, de la foto o del cálculo en vivo. */
export interface FilaDeProducto {
  idProducto: number;
  codigo: string;
  nombre: string;
  idLinea: number;
  unidades: Decimal;
  ventaNeta: Decimal;
  costoVenta: Decimal;
  perdidaInventario: Decimal;
  margenContribucion: Decimal;
  gastoAsignado: Decimal;
  utilidadNeta: Decimal;
}

export interface ResultadoProducto extends FilaDeProducto {
  mcPorcentaje: Decimal | null;
  resultado: Resultado;
  nombreLinea: string;
}

export interface ResultadoLinea {
  idLinea: number;
  nombre: string;
  unidades: Decimal;
  ventaNeta: Decimal;
  costoVenta: Decimal;
  perdidaInventario: Decimal;
  margenContribucion: Decimal;
  mcPorcentaje: Decimal | null;
  gastoAsignado: Decimal;
  utilidadNeta: Decimal;
  resultado: Resultado;
  cantidadProductos: number;
}

export interface TotalesDelNegocio {
  unidades: Decimal;
  ventaNeta: Decimal;
  costoVenta: Decimal;
  perdidaInventario: Decimal;
  margenContribucion: Decimal;
  mcPorcentaje: Decimal | null;
  /** G. */
  gastoTotal: Decimal;
  gastoAsignado: Decimal;
  gastoSinAsignar: Decimal;
  /** Σ UN_i (sin restar lo sin asignar). */
  utilidadNeta: Decimal;
  /** Σ UN − G sin asignar = Σ MC − G (spec §5.5): se compara con el resultado contable. */
  resultadoNegocio: Decimal;
  resultado: Resultado;
}

export interface EstadoArmado {
  productos: ResultadoProducto[];
  lineas: ResultadoLinea[];
  totales: TotalesDelNegocio;
}

const sumar = <T>(items: readonly T[], f: (item: T) => Decimal): Decimal =>
  items.reduce((s, i) => s.plus(f(i)), CERO);

const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function armarEstadoResultados(entrada: {
  productos: readonly FilaDeProducto[];
  /** Nombre de cada línea que aparece en `productos`. */
  nombresDeLineas: ReadonlyMap<number, string>;
  gastoTotal: Decimal;
  gastoSinAsignar: Decimal;
}): EstadoArmado {
  const nombreDe = (id: number) => entrada.nombresDeLineas.get(id) ?? '';
  const productos: ResultadoProducto[] = entrada.productos
    .map((p) => ({
      ...p,
      nombreLinea: nombreDe(p.idLinea),
      mcPorcentaje: porcentajeDe(p.margenContribucion, p.ventaNeta),
      resultado: resultadoDe(p.utilidadNeta),
    }))
    .sort(
      (a, b) =>
        comparar(a.nombreLinea, b.nombreLinea) ||
        a.idLinea - b.idLinea ||
        comparar(a.codigo, b.codigo) ||
        a.idProducto - b.idProducto,
    );

  const porLinea = new Map<number, ResultadoProducto[]>();
  for (const p of productos) {
    porLinea.set(p.idLinea, [...(porLinea.get(p.idLinea) ?? []), p]);
  }
  const lineas: ResultadoLinea[] = [...porLinea].map(([idLinea, ps]) => {
    const ventaNeta = sumar(ps, (p) => p.ventaNeta);
    const margenContribucion = sumar(ps, (p) => p.margenContribucion);
    const utilidadNeta = sumar(ps, (p) => p.utilidadNeta);
    return {
      idLinea,
      nombre: nombreDe(idLinea),
      unidades: sumar(ps, (p) => p.unidades),
      ventaNeta,
      costoVenta: sumar(ps, (p) => p.costoVenta),
      perdidaInventario: sumar(ps, (p) => p.perdidaInventario),
      margenContribucion,
      mcPorcentaje: porcentajeDe(margenContribucion, ventaNeta),
      gastoAsignado: sumar(ps, (p) => p.gastoAsignado),
      utilidadNeta,
      resultado: resultadoDe(utilidadNeta),
      cantidadProductos: ps.length,
    };
  });

  const ventaNeta = sumar(productos, (p) => p.ventaNeta);
  const margenContribucion = sumar(productos, (p) => p.margenContribucion);
  const utilidadNeta = sumar(productos, (p) => p.utilidadNeta);
  const resultadoNegocio = utilidadNeta.minus(entrada.gastoSinAsignar);
  return {
    productos,
    lineas,
    totales: {
      unidades: sumar(productos, (p) => p.unidades),
      ventaNeta,
      costoVenta: sumar(productos, (p) => p.costoVenta),
      perdidaInventario: sumar(productos, (p) => p.perdidaInventario),
      margenContribucion,
      mcPorcentaje: porcentajeDe(margenContribucion, ventaNeta),
      gastoTotal: entrada.gastoTotal,
      gastoAsignado: sumar(productos, (p) => p.gastoAsignado),
      gastoSinAsignar: entrada.gastoSinAsignar,
      utilidadNeta,
      resultadoNegocio,
      resultado: resultadoDe(resultadoNegocio),
    },
  };
}

/** Una posición del ranking: producto o línea, con lo que el ranking muestra. */
export interface FilaDeRanking<T> {
  posicion: number;
  fila: T;
}

export interface RankingArmado<T> {
  gana: FilaDeRanking<T>[];
  pierde: FilaDeRanking<T>[];
}

/**
 * Los que más ganan (UN > 0, de mayor a menor) y los que más pierden (UN < 0, de menor a mayor),
 * hasta `limite` en cada lista. UN 0 no entra en ninguna; a igual UN, por `clave`.
 */
export function armarRanking<T extends { utilidadNeta: Decimal }>(
  filas: readonly T[],
  clave: (fila: T) => string,
  limite: number,
): RankingArmado<T> {
  const lista = (
    elegidas: T[],
    orden: (a: Decimal, b: Decimal) => number,
  ): FilaDeRanking<T>[] =>
    elegidas
      .sort(
        (a, b) =>
          orden(a.utilidadNeta, b.utilidadNeta) || comparar(clave(a), clave(b)),
      )
      .slice(0, limite)
      .map((fila, i) => ({ posicion: i + 1, fila }));
  return {
    gana: lista(
      filas.filter((f) => f.utilidadNeta.gt(0)),
      (a, b) => b.comparedTo(a),
    ),
    pierde: lista(
      filas.filter((f) => f.utilidadNeta.lt(0)),
      (a, b) => a.comparedTo(b),
    ),
  };
}
