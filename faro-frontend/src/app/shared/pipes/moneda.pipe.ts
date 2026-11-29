import { isDevMode, Pipe, PipeTransform } from '@angular/core';

/** Número decimal de la API: signo opcional, enteros y decimales con punto (`"-40740.00"`). */
const NUMERO_API = /^(-?)(\d+)(?:\.(\d+))?$/;

/**
 * Monto en bolivianos con el formato de `es-BO` (`architecture.md` §12, decisiones 23 y 28):
 * `"40740.00"` → `"Bs 40.740,00"`.
 *
 * Recibe el **string** de la API y lo formatea como texto, sin convertirlo a `number` (sin
 * aritmética de punto flotante sobre montos): agrupa los enteros de a tres con `.` y separa los
 * decimales con `,`, como `Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' })`.
 *
 * - Negativo, siempre con `−` (U+2212) antes de "Bs": `"−Bs 1.234,50"`.
 * - Con `conSigno` (utilidad, MC, resultados y variaciones), positivo con `+`: `"+Bs 40.740,00"`.
 *   El cero va sin signo (respuesta 8 de F3).
 * - Muestra los decimales que trae el string, con un mínimo de 2 y sin redondear: un costo
 *   unitario de 4 decimales se ve con 4 (respuesta 9).
 * - Sin valor o con un texto que no es número: `'—'` (respuesta 10).
 */
@Pipe({ name: 'moneda' })
export class MonedaPipe implements PipeTransform {
  transform(valor: string | null | undefined, conSigno = false): string {
    if (valor === null || valor === undefined || valor === '') return '—';
    const partes = NUMERO_API.exec(valor);
    if (!partes) {
      if (isDevMode()) console.warn(`moneda: "${valor}" no es un monto`);
      return '—';
    }
    const [, menos, enteros, decimales = ''] = partes;
    const sinCeros = enteros.replace(/^0+(?=\d)/, '');
    const agrupados = sinCeros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const monto = `Bs ${agrupados},${decimales.padEnd(2, '0')}`;

    const esCero = sinCeros === '0' && /^0*$/.test(decimales);
    if (esCero) return monto;
    if (menos) return `−${monto}`;
    return conSigno ? `+${monto}` : monto;
  }
}
