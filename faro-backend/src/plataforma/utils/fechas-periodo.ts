import { fechaLegible } from '@common/utils/date.utils';

/**
 * Reglas de fecha de los documentos y de `fecha_inicio` (decisiones 39 y 59,
 * D1). Puras: «hoy» lo pasa quien llama, desde `Reloj.hoy()` (decisión 61).
 * Las fechas son `AAAA-MM-DD`, que se comparan bien como texto.
 */

export interface MesCalendario {
  anio: number;
  mes: number;
}

/** Cuántos meses hacia atrás puede empezar un negocio (decisión 59). */
export const MESES_ATRAS_FECHA_INICIO = 12;

const FORMATO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `true` si es `AAAA-MM-DD` y un día que existe (rechaza `2026-02-30`). */
export function esFechaValida(fecha: unknown): fecha is string {
  if (typeof fecha !== 'string') return false;
  const partes = FORMATO_DIA.exec(fecha);
  if (!partes) return false;
  const [anio, mes, dia] = partes.slice(1).map(Number);
  const instante = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    instante.getUTCFullYear() === anio &&
    instante.getUTCMonth() === mes - 1 &&
    instante.getUTCDate() === dia
  );
}

export function mesDe(fecha: string): MesCalendario {
  return { anio: Number(fecha.slice(0, 4)), mes: Number(fecha.slice(5, 7)) };
}

export function primerDiaDelMes(fecha: string): string {
  return `${fecha.slice(0, 7)}-01`;
}

/** Número de mes absoluto, para comparar y restar meses. */
function indiceMes({ anio, mes }: MesCalendario): number {
  return anio * 12 + (mes - 1);
}

/** `MM/AAAA`, para mensajes. */
export function mesLegible({ anio, mes }: MesCalendario): string {
  return `${String(mes).padStart(2, '0')}/${anio}`;
}

export interface ReglasFechaDocumento {
  /** `Reloj.hoy()`. */
  hoy: string;
  /** `negocio.fecha_inicio`: el piso de todo documento. */
  fechaInicio: string;
  /** Último mes `CERRADO` del negocio, o `null` si no cerró ninguno. */
  ultimoCerrado: MesCalendario | null;
}

/**
 * Mensaje de error de la fecha de un documento, o `null` si es válida. En orden:
 * formato, no posterior a hoy, no anterior a `fecha_inicio`, y un mes
 * **posterior al último cerrado** aunque los meses intermedios no tengan fila
 * de periodo (D1, respuesta 2: un piso único, como «Allow Posting From»).
 */
export function errorDeFechaDocumento(
  fecha: unknown,
  { hoy, fechaInicio, ultimoCerrado }: ReglasFechaDocumento,
): string | null {
  if (!esFechaValida(fecha)) {
    return 'La fecha debe tener el formato AAAA-MM-DD y ser un día válido.';
  }
  if (fecha > hoy) {
    return `La fecha ${fechaLegible(fecha)} es posterior a hoy (${fechaLegible(hoy)}).`;
  }
  if (fecha < fechaInicio) {
    return `La fecha ${fechaLegible(fecha)} es anterior al inicio del negocio en FARO (${fechaLegible(fechaInicio)}).`;
  }
  if (
    ultimoCerrado !== null &&
    indiceMes(mesDe(fecha)) <= indiceMes(ultimoCerrado)
  ) {
    return (
      `El mes ${mesLegible(mesDe(fecha))} está cerrado (el último mes cerrado es ` +
      `${mesLegible(ultimoCerrado)}). Registre la operación con una fecha de un mes abierto.`
    );
  }
  return null;
}

/**
 * Mensaje de error de `fecha_inicio`, o `null`: día 1 de un mes entre el mes
 * de `hoy` y 12 meses atrás (decisión 59). La usa el registro (D2).
 */
export function errorDeFechaInicio(fecha: unknown, hoy: string): string | null {
  if (!esFechaValida(fecha)) {
    return 'La fecha de inicio debe tener el formato AAAA-MM-DD y ser un día válido.';
  }
  if (fecha.slice(8) !== '01') {
    return 'La fecha de inicio debe ser el día 1 de un mes.';
  }
  const meses = indiceMes(mesDe(hoy)) - indiceMes(mesDe(fecha));
  if (meses < 0) {
    return 'La fecha de inicio no puede ser de un mes posterior al actual.';
  }
  if (meses > MESES_ATRAS_FECHA_INICIO) {
    return `La fecha de inicio puede ser como máximo de ${MESES_ATRAS_FECHA_INICIO} meses atrás.`;
  }
  return null;
}
