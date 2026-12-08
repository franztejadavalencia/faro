import { Linea } from './linea.model';

/** Espejo de `catalogo/dto/producto.dto.ts` (D4 y D7). */
export type UnidadProducto = 'UNIDAD' | 'KILOGRAMO' | 'LITRO' | 'METRO';

export interface Producto {
  idProducto: number;
  codigo: string;
  nombre: string;
  unidad: UnidadProducto;
  /** Precio al público con impuestos incluidos: texto con 2 decimales. */
  precioVenta: string;
  /** Texto con 3 decimales. */
  stockMinimo: string;
  activo: boolean;
  linea: Linea;
  /** Cantidad en la sucursal principal (3 decimales); la ve cualquiera. */
  stock: string;
  /** Costo promedio (4 decimales). **No llega** sin `productos.ver_costos` (decisiones 100 y 197). */
  costoPromedio?: string;
  /** Valor del inventario (2 decimales). **No llega** sin `productos.ver_costos`. */
  valor?: string;
}

/** `POST /productos`. Todo texto con su escala; el cliente no hace aritmética. */
export interface CrearProducto {
  codigo: string;
  nombre: string;
  idLinea: number;
  unidad?: UnidadProducto;
  precioVenta: string;
  stockMinimo?: string;
}

export type ActualizarProducto = Partial<CrearProducto>;

export interface FiltroProductos {
  /** Parte del código o del nombre. */
  q?: string;
  idLinea?: number;
  incluirInactivos?: boolean;
  pagina?: number;
  tamano?: number;
}
