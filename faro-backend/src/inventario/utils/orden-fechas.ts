import { fechaLegible } from '@common/utils/date.utils';
import { mesDe, mesLegible } from '@plataforma/utils/fechas-periodo';

/**
 * Regla de orden de fechas por producto y sucursal (decisión 54, spec §5.2): un movimiento no
 * puede tener fecha anterior al último del producto; el mismo día sí (dentro del día manda el
 * orden de registro). `null` si sirve; si no, el mensaje del 400.
 */
export function errorDeOrdenDeFecha(
  fecha: string,
  producto: { nombre: string; fechaUltimoMovimiento: string | null },
): string | null {
  const ultimo = producto.fechaUltimoMovimiento;
  if (ultimo === null || fecha >= ultimo) return null;
  return `El producto «${producto.nombre}» ya tiene movimientos con fecha ${fechaLegible(ultimo)}; registre esta operación con esa fecha o una posterior.`;
}

/**
 * Fecha de una anulación (decisión 55): la más temprana que respeta la regla de orden,
 * `max(fecha original, último movimiento de sus productos)`, y siempre en el mismo mes que el
 * original. Si cae en otro mes, `error` trae el mensaje del 400 (spec §7, «Limitación conocida»).
 */
export function fechaDeAnulacion(
  fechaOriginal: string,
  ultimosMovimientos: readonly (string | null)[],
): { fecha: string; error: string | null } {
  const fecha = ultimosMovimientos.reduce<string>(
    (max, f) => (f !== null && f > max ? f : max),
    fechaOriginal,
  );
  if (fecha.slice(0, 7) === fechaOriginal.slice(0, 7)) {
    return { fecha, error: null };
  }
  return {
    fecha,
    error:
      `No se puede anular: sus productos ya tienen movimientos con fecha ${fechaLegible(fecha)}, ` +
      `en un mes posterior al del documento (${mesLegible(mesDe(fechaOriginal))}), y la anulación ` +
      'debe quedar en el mismo mes. Corrija el error con un ajuste de inventario en el mes en curso.',
  };
}
