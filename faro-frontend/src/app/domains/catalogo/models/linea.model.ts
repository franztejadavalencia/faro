/** Espejo de `catalogo/dto/linea.dto.ts` (D4). */
export interface Linea {
  idLinea: number;
  nombre: string;
  activa: boolean;
}

export interface FiltroLineas {
  /** Parte del nombre. */
  q?: string;
  incluirInactivas?: boolean;
  pagina?: number;
  tamano?: number;
}
