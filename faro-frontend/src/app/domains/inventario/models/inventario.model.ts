import { UnidadProducto } from '../../catalogo/models/producto.model';

/** Espejo de `inventario/dto/inventario.dto.ts` (D8). Cantidades y costos son texto con su escala. */

export interface FiltroStock {
  /** Parte del código o del nombre. */
  q?: string;
  idLinea?: number;
  soloBajoMinimo?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface StockProducto {
  idProducto: number;
  codigo: string;
  nombre: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad: UnidadProducto;
  linea: { idLinea: number; nombre: string };
  /** 3 decimales, en la sucursal principal. */
  stock: string;
  stockMinimo: string;
  /** `stock < stockMinimo`: lo calcula el backend. */
  bajoMinimo: boolean;
  /** 4 decimales. **No llega** sin `inventario.ver_costos` (decisión 100). */
  costoPromedio?: string;
  /** 2 decimales. **No llega** sin `inventario.ver_costos`. */
  valor?: string;
}

export interface StockValorado {
  items: StockProducto[];
  total: number;
  pagina: number;
  tamano: number;
  /** Valor de **todo** el filtro, no solo de la página. **No llega** sin `inventario.ver_costos`. */
  totalValor?: string;
}

export interface FiltroKardex {
  /** `AAAA-MM-DD`; por defecto el primer día del mes en curso (La Paz). */
  desde?: string;
  /** `AAAA-MM-DD`; por defecto hoy (La Paz). */
  hasta?: string;
  pagina?: number;
  tamano?: number;
}

export type TipoDocumentoKardex = 'COMPRA' | 'VENTA' | 'AJUSTE_INVENTARIO';
export type TipoMovimiento = 'ENTRADA' | 'SALIDA';

export interface DocumentoKardex {
  tipo: TipoDocumentoKardex;
  id: number;
  numero: number;
}

export interface MovimientoKardex {
  idKardexMovimiento: number;
  fecha: string;
  tipo: TipoMovimiento;
  /** La fila revierte otra (una anulación). */
  esAnulacion: boolean;
  documento: DocumentoKardex;
  cantidad: string;
  /** **No llega** sin `inventario.ver_costos`. */
  costoUnitario?: string;
  valor?: string;
  saldoCantidad: string;
  saldoValor?: string;
}

export interface Kardex {
  producto: {
    idProducto: number;
    codigo: string;
    nombre: string;
    unidad: UnidadProducto;
  };
  desde: string;
  hasta: string;
  /** El saldo antes de `desde`; el valor no llega sin `ver_costos`. */
  saldoAnterior: { cantidad: string; valor?: string };
  items: MovimientoKardex[];
  total: number;
  pagina: number;
  tamano: number;
}
