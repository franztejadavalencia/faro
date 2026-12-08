/** La Paz está en `-04:00` todo el año (`ZONA_NEGOCIO`, decisión 130): sin horario de verano. */
const DESFASE_LA_PAZ_MS = -4 * 60 * 60 * 1000;

const formato = new Intl.DateTimeFormat('es', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export interface MesCalendario {
  anio: number;
  /** 1 a 12. */
  mes: number;
}

/** Un mes con su día 1 (`AAAA-MM-01`) y su nombre legible. */
export interface OpcionMes {
  valor: string;
  /** «Noviembre de 2026». */
  etiqueta: string;
}

/** El año y el mes de hoy **en La Paz** (no en la zona del equipo), para coincidir con `Reloj` del backend. */
export function mesActualEnLaPaz(ahora: Date = new Date()): MesCalendario {
  const local = new Date(ahora.getTime() + DESFASE_LA_PAZ_MS);
  return { anio: local.getUTCFullYear(), mes: local.getUTCMonth() + 1 };
}

const dosDigitos = (n: number): string => String(n).padStart(2, '0');

/** Índice lineal de un mes (años por 12 más el mes), para comparar y recorrer meses. */
export const indiceDeMes = ({ anio, mes }: MesCalendario): number =>
  anio * 12 + (mes - 1);

/** Un índice lineal de vuelta a año y mes. */
export const mesDeIndice = (indice: number): MesCalendario => ({
  anio: Math.floor(indice / 12),
  mes: (indice % 12) + 1,
});

/** `AAAA-MM-DD` o `AAAA-MM` a año y mes; `null` si no tiene ese formato. */
export function mesDeTexto(texto: string): MesCalendario | null {
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(texto);
  if (!m) return null;
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 ? { anio: Number(m[1]), mes } : null;
}

/** El mes con su día 1 y su nombre: `{ valor: '2026-11-01', etiqueta: 'Noviembre de 2026' }`. */
export function opcionDeMes(m: MesCalendario): OpcionMes {
  const nombre = formato.format(new Date(Date.UTC(m.anio, m.mes - 1, 1)));
  return {
    valor: `${m.anio}-${dosDigitos(m.mes)}-01`,
    etiqueta: nombre.charAt(0).toUpperCase() + nombre.slice(1),
  };
}
