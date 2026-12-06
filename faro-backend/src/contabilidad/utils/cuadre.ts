import { Decimal } from 'decimal.js';
import type {
  CodigoSistema,
  TipoCuenta,
} from '../constants/plan-cuentas.constants';

/**
 * El control de cuadre de spec §5.10 (D12, decisiones 213 y A1), puro: recibe las sumas que leen
 * las consultas de `CuadreService` y arma los valores por producto (spec §5.3), G (§5.4) y las tres
 * igualdades. Todo con `Decimal`.
 */

const CERO = new Decimal(0);

export interface CuentaDelCuadre {
  idCuenta: number;
  tipo: TipoCuenta;
  codigoSistema: CodigoSistema | null;
  idCuentaPadre: number | null;
}

/** Σ debe y Σ haber del mes de una cuenta y un producto (`null` sin auxiliar). */
export interface MovimientoDelMes {
  idCuenta: number;
  idProducto: number | null;
  debe: Decimal;
  haber: Decimal;
}

/** Saldo de Inventario (`debe − haber`) acumulado al fin del mes, por producto. */
export interface SaldoDeInventario {
  idProducto: number | null;
  saldo: Decimal;
}

/** Stock valorado del kardex al fin del mes (la última fila con `fecha <= hasta`), por producto. */
export interface ValorDeKardex {
  idProducto: number;
  valor: Decimal;
}

export interface ResultadoDeProducto {
  idProducto: number;
  ventas: Decimal;
  it: Decimal;
  /** VN_i = Ventas[i] − IT[i]. */
  ventaNeta: Decimal;
  /** CV_i. */
  costoVenta: Decimal;
  perdidas: Decimal;
  sobrantes: Decimal;
  /** Pérdidas[i] − Sobrantes[i]; puede ser negativa. */
  perdidaInventario: Decimal;
  /** MC_i = VN_i − CV_i − pérdida_i (spec §5.3). */
  margenContribucion: Decimal;
}

export interface DiferenciaDeInventario {
  idProducto: number | null;
  contable: Decimal;
  kardex: Decimal;
  diferencia: Decimal;
}

export interface Cuadre {
  porProducto: ResultadoDeProducto[];
  /** G: Σ de las subcuentas de `5.2.1` (spec §5.4). */
  gastos: Decimal;
  /** Ingresos − costos − gastos del mes. */
  resultadoContable: Decimal;
  inventario: {
    auxiliares: Decimal;
    cuenta: Decimal;
    kardex: Decimal;
    diferencias: DiferenciaDeInventario[];
    cuadra: boolean;
  };
  ventas: { auxiliares: Decimal; cuenta: Decimal; cuadra: boolean };
  resultado: {
    /** Σ UN_i con G sin repartir: Σ MC_i − G (spec §5.5, decisión 213). */
    utilidadProductos: Decimal;
    resultadoContable: Decimal;
    cuadra: boolean;
  };
  cuadra: boolean;
}

const sumar = (valores: readonly Decimal[]) =>
  valores.reduce((s, v) => s.plus(v), CERO);

export function armarCuadre(entrada: {
  cuentas: readonly CuentaDelCuadre[];
  movimientos: readonly MovimientoDelMes[];
  inventario: readonly SaldoDeInventario[];
  kardex: readonly ValorDeKardex[];
}): Cuadre {
  const cuentaDe = new Map(entrada.cuentas.map((c) => [c.idCuenta, c]));
  const porSistema = new Map(
    entrada.cuentas
      .filter((c) => c.codigoSistema !== null)
      .map((c) => [c.codigoSistema!, c.idCuenta]),
  );
  const idGastosOperacion = porSistema.get('GASTOS_OPERACION');

  const productos = new Map<number, ResultadoDeProducto>();
  const deProducto = (idProducto: number): ResultadoDeProducto => {
    let p = productos.get(idProducto);
    if (!p) {
      p = {
        idProducto,
        ventas: CERO,
        it: CERO,
        ventaNeta: CERO,
        costoVenta: CERO,
        perdidas: CERO,
        sobrantes: CERO,
        perdidaInventario: CERO,
        margenContribucion: CERO,
      };
      productos.set(idProducto, p);
    }
    return p;
  };

  let ventasCuenta = CERO;
  let ventasAuxiliares = CERO;
  let gastos = CERO;
  let resultadoContable = CERO;
  for (const m of entrada.movimientos) {
    const cuenta = cuentaDe.get(m.idCuenta);
    if (!cuenta) throw new Error(`La cuenta ${m.idCuenta} no está en el plan.`);
    const deudor = m.debe.minus(m.haber);
    const acreedor = m.haber.minus(m.debe);
    if (cuenta.tipo === 'INGRESO')
      resultadoContable = resultadoContable.plus(acreedor);
    if (cuenta.tipo === 'COSTO' || cuenta.tipo === 'GASTO') {
      resultadoContable = resultadoContable.minus(deudor);
    }
    if (
      idGastosOperacion !== undefined &&
      cuenta.idCuentaPadre === idGastosOperacion
    ) {
      gastos = gastos.plus(deudor);
    }
    if (cuenta.codigoSistema === 'VENTAS') {
      ventasCuenta = ventasCuenta.plus(acreedor);
      if (m.idProducto !== null)
        ventasAuxiliares = ventasAuxiliares.plus(acreedor);
    }
    if (m.idProducto === null) continue;
    const p = deProducto(m.idProducto);
    switch (cuenta.codigoSistema) {
      case 'VENTAS':
        p.ventas = p.ventas.plus(acreedor);
        break;
      case 'IT_GASTO':
        p.it = p.it.plus(deudor);
        break;
      case 'COSTO_VENTAS':
        p.costoVenta = p.costoVenta.plus(deudor);
        break;
      case 'PERDIDAS_INVENTARIO':
        p.perdidas = p.perdidas.plus(deudor);
        break;
      case 'SOBRANTES':
        p.sobrantes = p.sobrantes.plus(acreedor);
        break;
      default:
        // Inventario: es de balance, no del resultado del mes (va en la igualdad 1).
        break;
    }
  }
  // Solo los productos con algún movimiento en las cuentas de resultados del mes.
  const porProducto = [...productos.values()]
    .map((p) => {
      const ventaNeta = p.ventas.minus(p.it);
      const perdidaInventario = p.perdidas.minus(p.sobrantes);
      return {
        ...p,
        ventaNeta,
        perdidaInventario,
        margenContribucion: ventaNeta
          .minus(p.costoVenta)
          .minus(perdidaInventario),
      };
    })
    .filter(
      (p) =>
        !p.ventas.isZero() ||
        !p.it.isZero() ||
        !p.costoVenta.isZero() ||
        !p.perdidas.isZero() ||
        !p.sobrantes.isZero(),
    )
    .sort((x, y) => x.idProducto - y.idProducto);

  // Igualdad 1 (A1): los dos lados al fin del mes, unidos por producto (FULL OUTER JOIN).
  const contable = new Map<number | null, Decimal>();
  for (const s of entrada.inventario) {
    contable.set(
      s.idProducto,
      (contable.get(s.idProducto) ?? CERO).plus(s.saldo),
    );
  }
  const kardex = new Map<number | null, Decimal>();
  for (const k of entrada.kardex) {
    kardex.set(k.idProducto, (kardex.get(k.idProducto) ?? CERO).plus(k.valor));
  }
  const diferencias: DiferenciaDeInventario[] = [];
  for (const idProducto of new Set([...contable.keys(), ...kardex.keys()])) {
    const c = contable.get(idProducto) ?? CERO;
    const k = kardex.get(idProducto) ?? CERO;
    if (!c.equals(k)) {
      diferencias.push({
        idProducto,
        contable: c,
        kardex: k,
        diferencia: c.minus(k),
      });
    }
  }
  diferencias.sort((x, y) => (x.idProducto ?? 0) - (y.idProducto ?? 0));
  const inventarioCuenta = sumar([...contable.values()]);
  const inventarioAuxiliares = sumar(
    [...contable.entries()].filter(([id]) => id !== null).map(([, v]) => v),
  );
  const inventarioKardex = sumar([...kardex.values()]);

  const utilidadProductos = sumar(
    porProducto.map((p) => p.margenContribucion),
  ).minus(gastos);

  const inventario = {
    auxiliares: inventarioAuxiliares,
    cuenta: inventarioCuenta,
    kardex: inventarioKardex,
    diferencias,
    cuadra:
      diferencias.length === 0 &&
      inventarioAuxiliares.equals(inventarioCuenta) &&
      inventarioCuenta.equals(inventarioKardex),
  };
  const ventas = {
    auxiliares: ventasAuxiliares,
    cuenta: ventasCuenta,
    cuadra: ventasAuxiliares.equals(ventasCuenta),
  };
  const resultado = {
    utilidadProductos,
    resultadoContable,
    cuadra: utilidadProductos.equals(resultadoContable),
  };
  return {
    porProducto,
    gastos,
    resultadoContable,
    inventario,
    ventas,
    resultado,
    cuadra: inventario.cuadra && ventas.cuadra && resultado.cuadra,
  };
}
