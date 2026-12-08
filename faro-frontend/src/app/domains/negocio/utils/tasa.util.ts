/**
 * Una tasa fraccionaria como texto (`"0.1300"`) a porcentaje legible (`"13,00 %"`), moviendo la coma
 * dos lugares **sobre el texto**: sin convertir a `number` ni multiplicar (decisión 129: los importes
 * llegan como texto y no se hace aritmética con ellos). Si no es una fracción válida devuelve `'—'`.
 */
export function tasaComoPorcentaje(tasa: string | null | undefined): string {
  const m = /^(\d+)(?:\.(\d+))?$/.exec((tasa ?? '').trim());
  if (!m) return '—';
  const fraccion = (m[2] ?? '').padEnd(4, '0');
  const entera = `${m[1]}${fraccion.slice(0, 2)}`.replace(/^0+(?=\d)/, '');
  const decimales = fraccion.slice(2).replace(/0+$/, '').padEnd(2, '0');
  return `${entera},${decimales} %`;
}
