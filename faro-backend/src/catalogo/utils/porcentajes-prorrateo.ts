import { Decimal } from 'decimal.js';

export interface PorcentajeDeLinea {
  idLinea: number;
  porcentaje: Decimal.Value;
}

/** Los porcentajes de las líneas tienen que sumar exactamente esto. */
export const SUMA_PORCENTAJES = new Decimal(100);

/** Σ de los porcentajes, con `Decimal`. */
export function sumaDePorcentajes(
  porcentajes: readonly PorcentajeDeLinea[],
): Decimal {
  return porcentajes.reduce(
    (suma, p) => suma.plus(p.porcentaje),
    new Decimal(0),
  );
}

/** `true` si el juego suma exactamente 100 (lo exige el cierre con `MANUAL_LINEA`, decisión 143). */
export function sumaCien(porcentajes: readonly PorcentajeDeLinea[]): boolean {
  return sumaDePorcentajes(porcentajes).equals(SUMA_PORCENTAJES);
}

/**
 * Valida un juego de porcentajes por línea (spec §5.4, decisiones 143 y 175): al menos uno, sin
 * líneas repetidas, cada uno mayor que 0 y hasta 100 con 2 decimales, y que sumen **exactamente**
 * 100. Devuelve el mensaje del primer problema, o `null`. Pura: la usan el `PUT` y el cierre.
 */
export function errorDePorcentajes(
  porcentajes: readonly PorcentajeDeLinea[],
): string | null {
  if (porcentajes.length === 0) {
    return 'Indique el porcentaje de al menos una línea.';
  }
  const vistas = new Set<number>();
  for (const { idLinea, porcentaje } of porcentajes) {
    if (vistas.has(idLinea)) {
      return 'Una línea no puede repetirse en el reparto.';
    }
    vistas.add(idLinea);
    const valor = new Decimal(porcentaje);
    if (!valor.isFinite() || valor.lte(0) || valor.gt(100)) {
      return 'Cada porcentaje debe ser mayor que 0 y no pasar de 100.';
    }
    if (valor.decimalPlaces() > 2) {
      return 'Cada porcentaje admite como máximo 2 decimales.';
    }
  }
  const suma = sumaDePorcentajes(porcentajes);
  if (!suma.equals(SUMA_PORCENTAJES)) {
    return `Los porcentajes deben sumar 100 (suman ${suma.toFixed(2)}).`;
  }
  return null;
}
