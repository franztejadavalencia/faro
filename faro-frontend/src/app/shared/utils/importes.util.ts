import { normalizarNumero } from '../../domains/catalogo/utils/producto.util';

const MONTO = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Suma **exacta** de importes escritos por el usuario, en centavos enteros (`bigint`, sin `number` con
 * decimales: como la suma del prorrateo, V1b). Es solo informativa, para comparar con la factura antes de
 * enviar: el total oficial lo calcula el backend. Lo que no es un monto válido no suma. Devuelve el texto con
 * 2 decimales (`"1234.50"`) para el `MonedaPipe`.
 */
export function sumarImportes(importes: readonly string[]): string {
  let centavos = 0n;
  for (const texto of importes) {
    const partes = MONTO.exec(normalizarNumero(texto));
    if (!partes) continue;
    centavos +=
      BigInt(partes[1]) * 100n +
      BigInt((partes[2] ?? '').padEnd(2, '0') || '0');
  }
  const texto = centavos.toString().padStart(3, '0');
  return `${texto.slice(0, -2)}.${texto.slice(-2)}`;
}
