import { Decimal } from 'decimal.js';
import type {
  NaturalezaCuenta,
  TipoCuenta,
} from '../constants/plan-cuentas.constants';

/**
 * Fechas y saldos de los libros (D12, decisiones 213 a 215). Puras: «hoy» y `fecha_inicio` los
 * pasa quien llama.
 */

/** `AAAA-MM`. */
export const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Primer y último día del mes `AAAA-MM`. */
export function rangoDelMes(mes: string): { desde: string; hasta: string } {
  const anio = Number(mes.slice(0, 4));
  const numero = Number(mes.slice(5, 7));
  const ultimo = new Date(Date.UTC(anio, numero, 0)).getUTCDate();
  return {
    desde: `${mes}-01`,
    hasta: `${mes}-${String(ultimo).padStart(2, '0')}`,
  };
}

/** 400 si el mes es posterior al de hoy o anterior al de `fecha_inicio`; `null` si sirve. */
export function errorDeMes(
  mes: string,
  fechaInicio: string,
  hoy: string,
): string | null {
  if (mes > hoy.slice(0, 7)) {
    return `El mes ${mes} todavía no empezó.`;
  }
  if (mes < fechaInicio.slice(0, 7)) {
    return `El negocio empezó en ${fechaInicio.slice(0, 7)}: no hay datos de ${mes}.`;
  }
  return null;
}

/** Las cuentas de resultados reinician su saldo cada gestión (decisión 214). */
export const esDeResultados = (tipo: TipoCuenta): boolean =>
  tipo === 'INGRESO' || tipo === 'COSTO' || tipo === 'GASTO';

/** El 1 de enero de la gestión de `fecha` (DS 24051, art. 39: la comercial cierra el 31/12). */
export const inicioDeGestion = (fecha: string): string =>
  `${fecha.slice(0, 4)}-01-01`;

/**
 * El signo del saldo según la naturaleza: deudora `debe − haber`, acreedora `haber − debe`.
 */
export const signoDe = (naturaleza: NaturalezaCuenta): 1 | -1 =>
  naturaleza === 'DEUDORA' ? 1 : -1;

export function saldoSegun(
  naturaleza: NaturalezaCuenta,
  debe: Decimal.Value,
  haber: Decimal.Value,
): Decimal {
  return new Decimal(debe).minus(haber).times(signoDe(naturaleza));
}

/**
 * Desde qué fecha acumula el saldo de una cuenta en un día dado (decisión 214): las de balance,
 * desde siempre (`null`); las de resultados, desde el 1 de enero de esa gestión.
 */
export const acumulaDesde = (tipo: TipoCuenta, fecha: string): string | null =>
  esDeResultados(tipo) ? inicioDeGestion(fecha) : null;
