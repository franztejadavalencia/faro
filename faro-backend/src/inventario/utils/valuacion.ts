import { Decimal } from 'decimal.js';
import { redondearCosto, redondearMonto } from '@common/utils/math.utils';

/**
 * Valuación del inventario (`architecture.md` §5 y §7 Inventario; decisiones 29, 58 y 196). Pura y
 * con `Decimal`: el costo se calcula y se persiste al registrar, nunca al vuelo. De `fifo.util.ts`
 * de SIAP-Dev se porta la idea (asignaciones salida → capa), no el archivo.
 *
 * - El valor de una salida es `min(redondearMonto(cantidad × costo), valor del saldo)`; la que
 *   agota la cantidad se lleva todo el valor restante. Así el valor nunca queda negativo ni queda
 *   valor sin cantidad (decisiones 29 y 196).
 * - El promedio es derivado: `redondearCosto(valor / cantidad)` en cada movimiento; con cantidad
 *   0 conserva el último (para valuar un sobrante).
 */

const CERO = new Decimal(0);

export interface Saldo {
  cantidad: Decimal;
  valor: Decimal;
  costoPromedio: Decimal;
}

/** La salida pide más de lo que hay. El servicio lo responde con un 400 con el producto. */
export class StockInsuficienteError extends Error {
  constructor(
    readonly pedido: Decimal,
    readonly disponible: Decimal,
  ) {
    super(
      `Stock insuficiente: se piden ${pedido.toString()} y hay ${disponible.toString()}.`,
    );
    this.name = 'StockInsuficienteError';
  }
}

/** Promedio derivado; con cantidad 0 conserva `anterior`. Coincide con `ck_existencia_promedio`. */
export function costoPromedioDe(
  cantidad: Decimal,
  valor: Decimal,
  anterior: Decimal,
): Decimal {
  return cantidad.isZero() ? anterior : redondearCosto(valor.div(cantidad));
}

/**
 * Suma (o resta, con signo negativo) cantidad y valor exactos al saldo. Lanza `Error` si quedara
 * negativo o con valor sin cantidad: sería un bug del llamador.
 */
export function moverSaldo(
  saldo: Saldo,
  cantidad: Decimal,
  valor: Decimal,
): Saldo {
  const nueva = saldo.cantidad.plus(cantidad);
  const nuevoValor = saldo.valor.plus(valor);
  if (nueva.isNegative() || nuevoValor.isNegative()) {
    throw new Error(
      `El saldo quedaría negativo (cantidad ${nueva.toString()}, valor ${nuevoValor.toString()}).`,
    );
  }
  if (nueva.isZero() && !nuevoValor.isZero()) {
    throw new Error(
      `El saldo quedaría sin cantidad y con valor ${nuevoValor.toFixed(2)}.`,
    );
  }
  return {
    cantidad: nueva,
    valor: nuevoValor,
    costoPromedio: costoPromedioDe(nueva, nuevoValor, saldo.costoPromedio),
  };
}

/** Valor de tomar `cantidad` de un saldo `{ cantidad, valor }` al `costo` dado (con el tope). */
function valorDeSalida(
  disponible: Decimal,
  valorDisponible: Decimal,
  cantidad: Decimal,
  costo: Decimal,
): Decimal {
  if (cantidad.equals(disponible)) return valorDisponible;
  return Decimal.min(redondearMonto(cantidad.times(costo)), valorDisponible);
}

/** PPP: una entrada suma cantidad y valor y recalcula el promedio (spec §5.2). */
export function entradaPPP(
  saldo: Saldo,
  entrada: { cantidad: Decimal; valor: Decimal },
): Saldo {
  return moverSaldo(saldo, entrada.cantidad, entrada.valor);
}

export interface SalidaValuada {
  valor: Decimal;
  /** El promedio vigente antes de la salida. */
  costoUnitario: Decimal;
  saldo: Saldo;
}

/** PPP: una salida al promedio vigente, con el tope y el resto (decisiones 29 y 196). */
export function salidaPPP(saldo: Saldo, cantidad: Decimal): SalidaValuada {
  if (cantidad.gt(saldo.cantidad)) {
    throw new StockInsuficienteError(cantidad, saldo.cantidad);
  }
  const valor = valorDeSalida(
    saldo.cantidad,
    saldo.valor,
    cantidad,
    saldo.costoPromedio,
  );
  return {
    valor,
    costoUnitario: saldo.costoPromedio,
    saldo: moverSaldo(saldo, cantidad.neg(), valor.neg()),
  };
}

/** Capa de valoración PEPS: lo que el servicio lee y escribe de `lote`. */
export interface CapaPEPS {
  idLote: number;
  costoUnitario: Decimal;
  cantidadInicial: Decimal;
  valorInicial: Decimal;
  cantidadSaldo: Decimal;
  valorSaldo: Decimal;
}

/** PEPS: la capa nueva de una entrada, con el valor exacto que entró. */
export function entradaPEPS(entrada: {
  cantidad: Decimal;
  valor: Decimal;
  costoUnitario: Decimal;
}): Omit<CapaPEPS, 'idLote'> {
  return {
    costoUnitario: entrada.costoUnitario,
    cantidadInicial: entrada.cantidad,
    valorInicial: entrada.valor,
    cantidadSaldo: entrada.cantidad,
    valorSaldo: entrada.valor,
  };
}

/** Lo que una salida tomó de un lote (una fila del kardex). */
export interface AsignacionPEPS {
  idLote: number;
  cantidad: Decimal;
  costoUnitario: Decimal;
  valor: Decimal;
}

/**
 * PEPS: consume los lotes en el orden dado (`fecha`, `id_lote`). El consumo que agota un lote se
 * lleva su valor restante; el parcial, `min(redondearMonto(cantidad × costo), valor_saldo)`.
 * Devuelve las asignaciones y las capas tocadas con su saldo nuevo.
 */
export function consumirLotesPEPS(
  lotes: readonly CapaPEPS[],
  cantidad: Decimal,
): { asignaciones: AsignacionPEPS[]; lotes: CapaPEPS[] } {
  const disponible = lotes.reduce((s, l) => s.plus(l.cantidadSaldo), CERO);
  if (cantidad.gt(disponible)) {
    throw new StockInsuficienteError(cantidad, disponible);
  }
  const asignaciones: AsignacionPEPS[] = [];
  const tocados: CapaPEPS[] = [];
  let falta = cantidad;
  for (const lote of lotes) {
    if (falta.isZero()) break;
    if (lote.cantidadSaldo.isZero()) continue;
    const tomado = Decimal.min(falta, lote.cantidadSaldo);
    const valor = valorDeSalida(
      lote.cantidadSaldo,
      lote.valorSaldo,
      tomado,
      lote.costoUnitario,
    );
    asignaciones.push({
      idLote: lote.idLote,
      cantidad: tomado,
      costoUnitario: lote.costoUnitario,
      valor,
    });
    tocados.push({
      ...lote,
      cantidadSaldo: lote.cantidadSaldo.minus(tomado),
      valorSaldo: lote.valorSaldo.minus(valor),
    });
    falta = falta.minus(tomado);
  }
  return { asignaciones, lotes: tocados };
}

/**
 * PEPS: la anulación de una salida devuelve a cada lote exactamente lo que se le tomó. Lanza
 * `Error` si un lote superaría lo inicial (bug).
 */
export function reponerLotesPEPS(
  lotes: readonly CapaPEPS[],
  asignaciones: readonly AsignacionPEPS[],
): CapaPEPS[] {
  return lotes.map((lote) => {
    const suyas = asignaciones.filter((a) => a.idLote === lote.idLote);
    const cantidad = suyas.reduce((s, a) => s.plus(a.cantidad), CERO);
    const valor = suyas.reduce((s, a) => s.plus(a.valor), CERO);
    const repuesto = {
      ...lote,
      cantidadSaldo: lote.cantidadSaldo.plus(cantidad),
      valorSaldo: lote.valorSaldo.plus(valor),
    };
    if (
      repuesto.cantidadSaldo.gt(lote.cantidadInicial) ||
      repuesto.valorSaldo.gt(lote.valorInicial)
    ) {
      throw new Error(
        `El lote ${lote.idLote} superaría su cantidad o su valor inicial.`,
      );
    }
    return repuesto;
  });
}
