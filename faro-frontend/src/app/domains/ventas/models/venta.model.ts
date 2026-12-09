import { UnidadProducto } from '../../catalogo/models/producto.model';
import { CodigoRegimen } from '../../negocio/models/regimen.model';
import { MedioPago } from './pos.model';

/** Espejo de `ventas/dto/venta.dto.ts` (D10). Cantidades e importes son texto con su escala. */

export type TipoVenta = 'POS' | 'RESUMEN';

export interface LineaVenta {
  idVentaDetalle: number;
  idProducto: number;
  codigo: string;
  nombre: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad: UnidadProducto;
  /** 3 decimales. */
  cantidad: string;
  /** 4 decimales. */
  precioUnitario: string;
  /** Lo cobrado por la línea, con impuestos. */
  bruto: string;
  descuento: string;
  iva: string;
  it: string;
  /** La venta neta de la línea. */
  neto: string;
  /** **No llega** sin `ventas.ver_costos` (decisión 49). */
  costo?: string;
}

export interface VentaResumen {
  idVenta: number;
  numero: number;
  fecha: string;
  tipo: TipoVenta;
  vendedor: { idUsuario: number; nombre: string };
  regimen: { idRegimen: number; codigo: CodigoRegimen; nombre: string };
  medioPago: MedioPago;
  cantidadLineas: number;
  /** Lo cobrado, con impuestos. */
  totalBruto: string;
  totalDescuento: string;
  totalIva: string;
  totalIt: string;
  /** La venta neta (VN). */
  totalNeto: string;
  /** **No llega** sin `ventas.ver_costos`. */
  totalCosto?: string;
  anulado: boolean;
  motivoAnulacion: string | null;
  usuarioAnulacion: { idUsuario: number; nombre: string } | null;
}

export interface Venta extends VentaResumen {
  /** Hora de registro (ISO 8601). */
  fechaRegistro: string;
  lineas: LineaVenta[];
}

/** Totales de **todo** el filtro, sin las anuladas (aunque se muestren). */
export interface ResumenVentas {
  cantidad: number;
  totalBruto: string;
  totalNeto: string;
}

export interface PaginaVentas {
  items: VentaResumen[];
  total: number;
  pagina: number;
  tamano: number;
  resumen: ResumenVentas;
}

export interface FiltroVentas {
  /** `AAAA-MM-DD`; por defecto hoy (La Paz). */
  desde?: string;
  /** `AAAA-MM-DD`; por defecto hoy (La Paz). */
  hasta?: string;
  /** El vendedor. */
  idUsuario?: number;
  tipo?: TipoVenta;
  /** Por defecto solo las no anuladas. */
  incluirAnulados?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface LineaResumidaNueva {
  idProducto: number;
  cantidad: string;
  /** Lo cobrado por la línea, con impuestos: hasta 2 decimales (decisión 207). */
  importe: string;
}

export interface CrearVentaResumida {
  fecha: string;
  /** El vendedor; sin él, el usuario de la sesión. */
  idUsuario?: number;
  medioPago: MedioPago;
  /** UUID del formulario: un reenvío con la misma clave devuelve la venta guardada (decisión 208). */
  claveEnvio: string;
  lineas: LineaResumidaNueva[];
}

/** `repetida` si el backend respondió 200: la venta ya estaba guardada con esa clave. */
export interface ResultadoVenta {
  venta: Venta;
  repetida: boolean;
}
