import { UnidadProducto } from '../../catalogo/models/producto.model';

/** Espejo de `compras/dto/compra.dto.ts` (D9). Cantidades e importes son texto con su escala. */

export type MedioPago = 'EFECTIVO' | 'BANCO';
export type CodigoRegimen = 'GENERAL' | 'SIMPLIFICADO';

export interface LineaCompra {
  idCompraDetalle: number;
  idProducto: number;
  codigo: string;
  nombre: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad: UnidadProducto;
  /** 3 decimales. */
  cantidad: string;
  /** Los montos **no llegan** sin `compras.ver_costos` (decisión 205). */
  precioUnitario?: string;
  /** Lo pagado por la línea, con impuestos. */
  bruto?: string;
  descuento?: string;
  iva?: string;
  neto?: string;
  costoUnitario?: string;
}

export interface CompraResumen {
  idCompra: number;
  numero: number;
  fecha: string;
  proveedor: { idProveedor: number; nombre: string } | null;
  regimen: { idRegimen: number; codigo: CodigoRegimen; nombre: string };
  conFactura: boolean;
  numeroFactura: string | null;
  medioPago: MedioPago;
  cantidadLineas: number;
  /** El total pagado. **No llega** sin `compras.ver_costos`, igual que los otros tres. */
  totalBruto?: string;
  totalDescuento?: string;
  totalIva?: string;
  totalNeto?: string;
  anulado: boolean;
  motivoAnulacion: string | null;
  usuarioAnulacion: { idUsuario: number; nombre: string } | null;
}

export interface Compra extends CompraResumen {
  observacion: string | null;
  lineas: LineaCompra[];
}

export interface FiltroCompras {
  /** `AAAA-MM-DD`; por defecto el primer día del mes en curso (La Paz). */
  desde?: string;
  /** `AAAA-MM-DD`; por defecto hoy (La Paz). */
  hasta?: string;
  idProveedor?: number;
  /** Por defecto solo las no anuladas. */
  incluirAnulados?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface LineaCompraNueva {
  idProducto: number;
  cantidad: string;
  /** Lo pagado por la línea, con impuestos (decisión 204): 2 decimales como máximo. */
  importe: string;
}

export interface CrearCompra {
  fecha: string;
  /** Sin proveedor: se omite (decisión 177). */
  idProveedor?: number;
  conFactura: boolean;
  /** Solo con factura. */
  numeroFactura?: string;
  medioPago: MedioPago;
  /** UUID del formulario: un reenvío con la misma clave devuelve la compra guardada (decisión 212). */
  claveEnvio: string;
  observacion?: string;
  lineas: LineaCompraNueva[];
}

/** Lo que devuelve el registro: `repetida` si el backend respondió 200 (la compra ya estaba guardada). */
export interface ResultadoCompra {
  compra: Compra;
  repetida: boolean;
}
