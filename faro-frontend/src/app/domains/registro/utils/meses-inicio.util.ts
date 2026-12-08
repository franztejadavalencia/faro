export interface MesDeInicio {
  /** `AAAA-MM-01`, como lo pide `fechaInicio`. */
  valor: string;
  /** «Noviembre de 2026». */
  etiqueta: string;
}

/** La Paz está en `-04:00` todo el año (`ZONA_NEGOCIO`, decisión 130): sin horario de verano. */
const DESFASE_LA_PAZ_MS = -4 * 60 * 60 * 1000;
const MESES = 13;

const formato = new Intl.DateTimeFormat('es', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** El año y el mes de hoy **en La Paz** (no en la zona del equipo), para coincidir con `Reloj` del backend. */
export function mesActualEnLaPaz(ahora: Date = new Date()): {
  anio: number;
  mes: number;
} {
  const local = new Date(ahora.getTime() + DESFASE_LA_PAZ_MS);
  return { anio: local.getUTCFullYear(), mes: local.getUTCMonth() + 1 };
}

const dosDigitos = (n: number): string => String(n).padStart(2, '0');

/**
 * Los 13 meses que acepta el registro (decisión 59): del actual hacia atrás, hasta hace 12 meses. El
 * primero es el actual, el valor por defecto. Siempre el día 1, así que no hay fecha inválida que elegir.
 */
export function mesesDeInicio(ahora: Date = new Date()): MesDeInicio[] {
  const { anio, mes } = mesActualEnLaPaz(ahora);
  return Array.from({ length: MESES }, (_, atras) => {
    const total = anio * 12 + (mes - 1) - atras;
    const a = Math.floor(total / 12);
    const m = (total % 12) + 1;
    const nombre = formato.format(new Date(Date.UTC(a, m - 1, 1)));
    return {
      valor: `${a}-${dosDigitos(m)}-01`,
      etiqueta: nombre.charAt(0).toUpperCase() + nombre.slice(1),
    };
  });
}
