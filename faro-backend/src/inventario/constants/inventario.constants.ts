/** Tipos de ajuste de inventario (§7 Documentos). El inventario inicial es `INICIAL`. */
export const TIPOS_AJUSTE = [
  'INICIAL',
  'MERMA',
  'ROTURA',
  'VENCIMIENTO',
  'CONTEO',
  'SOBRANTE',
] as const;
export type TipoAjuste = (typeof TIPOS_AJUSTE)[number];

/** Signo de una línea de ajuste: entrada (1) o salida (-1). */
export const SIGNOS_AJUSTE = [1, -1] as const;
export type SignoAjuste = (typeof SIGNOS_AJUSTE)[number];

export const TIPOS_KARDEX = ['ENTRADA', 'SALIDA'] as const;
export type TipoKardex = (typeof TIPOS_KARDEX)[number];
