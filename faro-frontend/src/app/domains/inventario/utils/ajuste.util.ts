import { TipoAjuste } from '../models/ajuste.model';

/** Líneas por ajuste (`MAX_LINEAS_AJUSTE` del backend): el inicial en tandas no necesita más. */
export const MAX_LINEAS_AJUSTE = 500;
/** Texto con el que arranca el motivo del inventario inicial; se puede editar. */
export const MOTIVO_INICIAL = 'Inventario inicial';
export const MOTIVO_MAXIMO = 500;

/** Mismo formato que el backend (`FORMATO_COSTO`): texto, hasta 4 decimales. */
export const FORMATO_COSTO = /^\d{1,10}(\.\d{1,4})?$/;

export const esCostoValido = (texto: string): boolean =>
  FORMATO_COSTO.test(texto.trim().replace(',', '.'));

export const TIPOS_AJUSTE: readonly { codigo: TipoAjuste; nombre: string }[] = [
  { codigo: 'INICIAL', nombre: 'Inventario inicial' },
  { codigo: 'MERMA', nombre: 'Merma' },
  { codigo: 'ROTURA', nombre: 'Rotura' },
  { codigo: 'VENCIMIENTO', nombre: 'Vencimiento' },
  { codigo: 'SOBRANTE', nombre: 'Sobrante' },
  { codigo: 'CONTEO', nombre: 'Conteo físico' },
];

/** Los tipos que se eligen en el formulario de ajuste (el inicial tiene su propio botón). */
export const TIPOS_ELEGIBLES = TIPOS_AJUSTE.filter(
  (t) => t.codigo !== 'INICIAL',
);

export function nombreDeTipoAjuste(tipo: TipoAjuste): string {
  return TIPOS_AJUSTE.find((t) => t.codigo === tipo)?.nombre ?? tipo;
}

/** ¿El tipo pide o admite un costo unitario? Las salidas (merma, rotura, vencimiento) no. */
export type UsoDelCosto = 'obligatorio' | 'opcional' | 'ninguno';

export function usoDelCosto(tipo: TipoAjuste): UsoDelCosto {
  if (tipo === 'INICIAL') return 'obligatorio';
  return tipo === 'SOBRANTE' || tipo === 'CONTEO' ? 'opcional' : 'ninguno';
}

/**
 * Los mensajes del backend nombran los productos entre «», p. ej. «Ya están en un inventario inicial vigente:
 * «Leche», «Pan». …». Devuelve, por cada nombre dado, el primer mensaje que lo nombra (o `null`).
 */
export function mensajeDeProducto(
  mensajes: readonly string[],
  nombre: string,
): string | null {
  const marca = `«${nombre}»`;
  return mensajes.find((m) => m.includes(marca)) ?? null;
}

/** Hoy como `AAAA-MM-DD` en el día de La Paz (decisión 130), sin importar la zona del equipo. */
export function hoyEnNegocio(ahora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(ahora);
  const de = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${de('year')}-${de('month')}-${de('day')}`;
}
