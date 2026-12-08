/** Contratos de `GET /api/bitacora` (B7, decisión 104): espejo de `filtro-bitacora.dto.ts`. */
export interface UsuarioBitacora {
  id: number;
  nombre: string;
}

export interface RegistroBitacora {
  id: number;
  /** Instante ISO: se muestra en la zona del negocio (decisión 130). */
  fecha: string;
  evento: string;
  usuario: UsuarioBitacora | null;
  ip: string | null;
  /** Texto de los datos del evento; nunca un secreto (decisión 93). */
  detalle: Record<string, unknown> | null;
  url: string | null;
  metodo: string | null;
}

export interface PaginaBitacora {
  items: RegistroBitacora[];
  total: number;
  pagina: number;
  tamano: number;
}

/** Filtros opcionales; `desde` y `hasta` son `AAAA-MM-DD`, inclusivos, en la zona del negocio. */
export interface FiltroBitacora {
  idUsuario?: number | null;
  evento?: string | null;
  desde?: string | null;
  hasta?: string | null;
  pagina?: number;
  tamano?: number;
}
