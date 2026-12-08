export interface ParDetalle {
  clave: string;
  valor: string;
}

const PROFUNDIDAD_MAXIMA = 3;

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'string') return valor || '—';
  if (typeof valor === 'number' || typeof valor === 'boolean')
    return String(valor);
  return JSON.stringify(valor);
}

/**
 * Los datos de un evento como pares clave-valor **de texto** (se pintan con interpolación, nunca como
 * HTML). Un objeto anidado se aplana con `clave.subclave` hasta 3 niveles y una lista se une con comas;
 * más abajo queda como JSON.
 */
export function paresDeDetalle(
  detalle: Record<string, unknown> | null | undefined,
  prefijo = '',
  nivel = 1,
): ParDetalle[] {
  if (!detalle) return [];
  const pares: ParDetalle[] = [];
  for (const [clave, valor] of Object.entries(detalle)) {
    const nombre = prefijo ? `${prefijo}.${clave}` : clave;
    if (Array.isArray(valor)) {
      pares.push({
        clave: nombre,
        valor: valor.length ? valor.map(texto).join(', ') : '—',
      });
    } else if (
      valor !== null &&
      typeof valor === 'object' &&
      nivel < PROFUNDIDAD_MAXIMA
    ) {
      pares.push(
        ...paresDeDetalle(valor as Record<string, unknown>, nombre, nivel + 1),
      );
    } else {
      pares.push({ clave: nombre, valor: texto(valor) });
    }
  }
  return pares;
}
