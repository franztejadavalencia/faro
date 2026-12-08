/** Porcentajes como texto con hasta 2 decimales (`FORMATO_PORCENTAJE` del backend: `/^\d{1,3}(\.\d{1,2})?$/`). */
const FORMATO = /^\d{1,3}(?:\.\d{1,2})?$/;

/** Los 100 % en centésimas: la suma se hace con enteros, nunca con `number` decimal (decisión 129). */
export const CIEN_CENTESIMAS = 10_000;

/**
 * Un porcentaje escrito (`"33.33"`, también con coma: `"33,33"`) a **centésimas enteras** (`3333`); `null`
 * si no cumple el formato del backend o pasa de 100. Vacío cuenta como 0, para un campo sin llenar.
 */
export function centesimasDe(texto: string | null | undefined): number | null {
  const limpio = (texto ?? '').trim().replace(',', '.');
  if (limpio === '') return 0;
  if (!FORMATO.test(limpio)) return null;
  const [entera, decimales = ''] = limpio.split('.');
  const centesimas = Number(entera) * 100 + Number(decimales.padEnd(2, '0'));
  return centesimas > CIEN_CENTESIMAS ? null : centesimas;
}

/** Centésimas a texto con 2 decimales: `3333` → `"33.33"`; es el formato que se envía. */
export function textoDeCentesimas(centesimas: number): string {
  const entera = Math.trunc(centesimas / 100);
  const decimales = String(centesimas % 100).padStart(2, '0');
  return `${entera}.${decimales}`;
}

/** Centésimas a texto para mostrar, con coma: `3333` → `"33,33"`. */
export function porcentajeLegible(centesimas: number): string {
  return textoDeCentesimas(centesimas).replace('.', ',');
}

export interface SumaPorcentajes {
  /** Σ en centésimas; `null` si algún campo no es un porcentaje válido. */
  centesimas: number | null;
  /** Suma exactamente 100. */
  completo: boolean;
  /** Centésimas que faltan para llegar a 100 (0 si ya llegó o se pasó). */
  faltan: number;
  /** Centésimas que sobran sobre 100 (0 si no se pasó). */
  sobran: number;
}

/** Suma en vivo de los campos escritos, sin decimales de punto flotante. */
export function sumarPorcentajes(
  textos: readonly (string | null | undefined)[],
): SumaPorcentajes {
  let total = 0;
  for (const texto of textos) {
    const c = centesimasDe(texto);
    if (c === null) {
      return { centesimas: null, completo: false, faltan: 0, sobran: 0 };
    }
    total += c;
  }
  return {
    centesimas: total,
    completo: total === CIEN_CENTESIMAS,
    faltan: Math.max(0, CIEN_CENTESIMAS - total),
    sobran: Math.max(0, total - CIEN_CENTESIMAS),
  };
}
