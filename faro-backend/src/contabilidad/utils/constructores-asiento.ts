import { Decimal } from 'decimal.js';
import type { MedioPago } from '@common/constants/documentos.constants';
import type {
  SignoAjuste,
  TipoAjuste,
} from '@inventario/constants/inventario.constants';
import type { CodigoSistema } from '../constants/plan-cuentas.constants';
import type {
  AsientoConstruido,
  CuentaRef,
  LineaConstruida,
} from '../types/asiento.types';

/**
 * Constructores puros de los asientos de spec §5.9 (`architecture.md` §8): sin base de datos ni
 * Nest. Reciben el documento con su desglose ya hecho (decisión 172) y devuelven las líneas con
 * la cuenta por `codigo_sistema` (o por `id_cuenta` en el gasto), **nunca por el código contable**
 * (lo vigila una guarda en el spec).
 *
 * - Los totales de la cabecera dan el lado de caja e impuestos y las líneas del documento dan el
 *   lado con producto: si el documento no cuadra con sus líneas, el asiento sale descuadrado y
 *   `AsientoService.registrar` lo rechaza (500).
 * - Las líneas en cero se omiten. Un documento de valor cero da un asiento sin líneas, que
 *   `registrar` no inserta (decisión 191).
 * - Las cuentas con auxiliar llevan una línea por línea del documento; las demás van sumadas.
 */

const CERO = new Decimal(0);
const LARGO_GLOSA = 300;

const cuenta = (codigoSistema: CodigoSistema): CuentaRef => ({ codigoSistema });

const alDebe = (
  ref: CuentaRef,
  monto: Decimal,
  idProducto: number | null = null,
): LineaConstruida => ({ cuenta: ref, idProducto, debe: monto, haber: CERO });

const alHaber = (
  ref: CuentaRef,
  monto: Decimal,
  idProducto: number | null = null,
): LineaConstruida => ({ cuenta: ref, idProducto, debe: CERO, haber: monto });

/** `EFECTIVO` → Caja; `BANCO` (transferencia o QR) → Bancos (spec §5.8). */
export const cuentaDeMedioPago = (medioPago: MedioPago): CuentaRef =>
  cuenta(medioPago === 'EFECTIVO' ? 'CAJA' : 'BANCOS');

/** La glosa cabe en `varchar(300)`; se cuenta por caracteres, como PostgreSQL. */
export const recortarGlosa = (texto: string): string =>
  Array.from(texto).slice(0, LARGO_GLOSA).join('');

const asiento = (
  glosa: string,
  lineas: readonly LineaConstruida[],
): AsientoConstruido => ({
  glosa: recortarGlosa(glosa),
  lineas: lineas.filter((l) => !l.debe.isZero() || !l.haber.isZero()),
});

/** Inventario inicial: Inventario [p] al debe y Capital al haber (spec §5.9). */
export interface InventarioInicialParaAsiento {
  numero: number;
  lineas: readonly { idProducto: number; signo: SignoAjuste; valor: Decimal }[];
}

export function asientoInventarioInicial(
  ajuste: InventarioInicialParaAsiento,
): AsientoConstruido {
  if (ajuste.lineas.some((l) => l.signo !== 1)) {
    throw new Error('El inventario inicial solo tiene entradas (signo 1).');
  }
  const total = ajuste.lineas.reduce((s, l) => s.plus(l.valor), CERO);
  return asiento(`Inventario inicial (ajuste N° ${ajuste.numero})`, [
    ...ajuste.lineas.map((l) =>
      alDebe(cuenta('INVENTARIO'), l.valor, l.idProducto),
    ),
    alHaber(cuenta('CAPITAL'), total),
  ]);
}

/**
 * Compra: Inventario [p] con el neto de cada línea (el costo) y el crédito fiscal al debe; Caja o
 * Bancos con lo pagado (`total_neto + total_iva`) al haber.
 */
export interface CompraParaAsiento {
  numero: number;
  medioPago: MedioPago;
  totalIva: Decimal;
  totalNeto: Decimal;
  lineas: readonly { idProducto: number; neto: Decimal }[];
}

export function asientoCompra(compra: CompraParaAsiento): AsientoConstruido {
  return asiento(`Compra N° ${compra.numero}`, [
    ...compra.lineas.map((l) =>
      alDebe(cuenta('INVENTARIO'), l.neto, l.idProducto),
    ),
    alDebe(cuenta('CREDITO_FISCAL_IVA'), compra.totalIva),
    alHaber(
      cuentaDeMedioPago(compra.medioPago),
      compra.totalNeto.plus(compra.totalIva),
    ),
  ]);
}

/**
 * Venta: Caja o Bancos con lo cobrado e IT [p] al debe; Ventas [p] con `neto + it`, el débito
 * fiscal e IT por pagar al haber. Así `Ventas[i] − IT[i] = neto_i = VN_i` (spec §5.10).
 */
export interface VentaParaAsiento {
  numero: number;
  medioPago: MedioPago;
  totalBruto: Decimal;
  totalDescuento: Decimal;
  totalIva: Decimal;
  totalIt: Decimal;
  lineas: readonly { idProducto: number; neto: Decimal; it: Decimal }[];
}

export function asientoVenta(venta: VentaParaAsiento): AsientoConstruido {
  return asiento(`Venta N° ${venta.numero}`, [
    alDebe(
      cuentaDeMedioPago(venta.medioPago),
      venta.totalBruto.minus(venta.totalDescuento),
    ),
    ...venta.lineas.map((l) => alDebe(cuenta('IT_GASTO'), l.it, l.idProducto)),
    ...venta.lineas.map((l) =>
      alHaber(cuenta('VENTAS'), l.neto.plus(l.it), l.idProducto),
    ),
    alHaber(cuenta('DEBITO_FISCAL_IVA'), venta.totalIva),
    alHaber(cuenta('IT_POR_PAGAR'), venta.totalIt),
  ]);
}

/** Costo de la venta: Costo de mercaderías vendidas [p] al debe e Inventario [p] al haber. */
export interface CostoVentaParaAsiento {
  numero: number;
  lineas: readonly { idProducto: number; costo: Decimal }[];
}

export function asientoCostoVenta(
  venta: CostoVentaParaAsiento,
): AsientoConstruido {
  return asiento(`Costo de la venta N° ${venta.numero}`, [
    ...venta.lineas.map((l) =>
      alDebe(cuenta('COSTO_VENTAS'), l.costo, l.idProducto),
    ),
    ...venta.lineas.map((l) =>
      alHaber(cuenta('INVENTARIO'), l.costo, l.idProducto),
    ),
  ]);
}

/**
 * Gasto: la subcuenta de su categoría (por `id_cuenta`) con el neto y el crédito fiscal al debe;
 * Caja o Bancos con el bruto al haber.
 */
export interface GastoParaAsiento {
  numero: number;
  descripcion: string;
  medioPago: MedioPago;
  idCuentaGasto: number;
  bruto: Decimal;
  iva: Decimal;
  neto: Decimal;
}

export function asientoGasto(gasto: GastoParaAsiento): AsientoConstruido {
  return asiento(`Gasto N° ${gasto.numero} · ${gasto.descripcion}`, [
    alDebe({ idCuenta: gasto.idCuentaGasto }, gasto.neto),
    alDebe(cuenta('CREDITO_FISCAL_IVA'), gasto.iva),
    alHaber(cuentaDeMedioPago(gasto.medioPago), gasto.bruto),
  ]);
}

/**
 * Ajuste (no el inicial): una salida (signo −1) va a Pérdidas [p] contra Inventario [p]; una
 * entrada (signo 1), a Inventario [p] contra Sobrantes [p]. Un `CONTEO` puede tener las dos.
 */
export interface AjusteParaAsiento {
  numero: number;
  tipo: Exclude<TipoAjuste, 'INICIAL'>;
  lineas: readonly { idProducto: number; signo: SignoAjuste; valor: Decimal }[];
}

export function asientoAjuste(ajuste: AjusteParaAsiento): AsientoConstruido {
  if ((ajuste.tipo as TipoAjuste) === 'INICIAL') {
    throw new Error(
      'El inventario inicial se arma con asientoInventarioInicial.',
    );
  }
  const lineas = ajuste.lineas.flatMap(({ idProducto, signo, valor }) =>
    signo === -1
      ? [
          alDebe(cuenta('PERDIDAS_INVENTARIO'), valor, idProducto),
          alHaber(cuenta('INVENTARIO'), valor, idProducto),
        ]
      : [
          alDebe(cuenta('INVENTARIO'), valor, idProducto),
          alHaber(cuenta('SOBRANTES'), valor, idProducto),
        ],
  );
  return asiento(
    `Ajuste de inventario N° ${ajuste.numero} (${ajuste.tipo})`,
    lineas,
  );
}

/** Un asiento por documento (decisión 170): la glosa de `a` y las líneas de los dos. */
export function unirAsientos(
  a: AsientoConstruido,
  b: AsientoConstruido,
): AsientoConstruido {
  return { glosa: a.glosa, lineas: [...a.lineas, ...b.lineas] };
}

/** Debe ↔ haber: las líneas del asiento inverso (una anulación). */
export function invertir<T extends { debe: Decimal; haber: Decimal }>(
  lineas: readonly T[],
): T[] {
  return lineas.map((l) => ({ ...l, debe: l.haber, haber: l.debe }));
}

/** Glosa del asiento de reversión. */
export const glosaDeReversion = (numero: number, glosa: string): string =>
  recortarGlosa(`Reversión del asiento N° ${numero} · ${glosa}`);
