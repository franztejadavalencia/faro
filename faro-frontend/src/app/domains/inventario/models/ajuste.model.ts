import { UnidadProducto } from '../../catalogo/models/producto.model';

/** Espejo de `inventario/dto/ajuste-inventario.dto.ts` (D8). Cantidades y costos son texto con su escala. */

export type TipoAjuste =
  'INICIAL' | 'MERMA' | 'ROTURA' | 'VENCIMIENTO' | 'CONTEO' | 'SOBRANTE';

/** Entrada (1) o salida (-1) de una línea. */
export type SignoAjuste = 1 | -1;

export interface LineaAjuste {
  idAjusteInventarioDetalle: number;
  idProducto: number;
  codigo: string;
  nombre: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad: UnidadProducto;
  signo: SignoAjuste;
  /** 3 decimales. */
  cantidad: string;
  /** 4 decimales. **No llega** sin `ajustes_inventario.ver_costos` (decisión 100). */
  costoUnitario?: string;
  /** 2 decimales. **No llega** sin `ajustes_inventario.ver_costos`. */
  valor?: string;
}

export interface AjusteResumen {
  idAjusteInventario: number;
  numero: number;
  fecha: string;
  tipo: TipoAjuste;
  motivo: string;
  cantidadLineas: number;
  /** Suma de valores. **No llega** sin `ajustes_inventario.ver_costos`. */
  totalValor?: string;
  anulado: boolean;
  motivoAnulacion: string | null;
  usuarioAnulacion: { idUsuario: number; nombre: string } | null;
}

export interface Ajuste extends AjusteResumen {
  lineas: LineaAjuste[];
}

export interface FiltroAjustes {
  /** `AAAA-MM-DD`; por defecto el primer día del mes en curso (La Paz). */
  desde?: string;
  /** `AAAA-MM-DD`; por defecto hoy (La Paz). */
  hasta?: string;
  tipo?: TipoAjuste;
  /** Por defecto solo los no anulados. */
  incluirAnulados?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface LineaAjusteNueva {
  idProducto: number;
  /** En un `CONTEO`, la cantidad **contada**: la diferencia la calcula el backend (decisión 199). */
  cantidad: string;
  /** Obligatorio en el `INICIAL`; opcional en una entrada; no se envía en una salida. */
  costoUnitario?: string;
}

export interface CrearAjuste {
  tipo: TipoAjuste;
  /** No va en el `INICIAL`: toma la fecha de inicio del negocio (decisión 178). */
  fecha?: string;
  motivo: string;
  lineas: LineaAjusteNueva[];
}
