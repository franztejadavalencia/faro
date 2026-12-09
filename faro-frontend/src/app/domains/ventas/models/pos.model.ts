import { UnidadProducto } from '../../catalogo/models/producto.model';

/** Espejo de `ventas/dto/venta.dto.ts` (D10): la venta del POS y su comprobante interno. */

export type MedioPago = 'EFECTIVO' | 'BANCO';

export interface LineaPosNueva {
  idProducto: number;
  /** Texto con hasta 3 decimales; el precio no viaja: lo lee el servidor (decisión 206). */
  cantidad: string;
}

export interface CrearVentaPos {
  /** UUID de la venta: un reenvío con la misma clave devuelve la venta guardada (decisión 119). */
  claveEnvio: string;
  medioPago: MedioPago;
  lineas: LineaPosNueva[];
}

export interface LineaComprobante {
  idProducto: number;
  codigo: string;
  nombre: string;
  /** Para mostrar la cantidad por su unidad: entera en `UNIDAD`, 3 decimales en el resto. */
  unidad: UnidadProducto;
  cantidad: string;
  precioUnitario: string;
  /** Cantidad × precio, redondeado a 2 decimales. */
  importe: string;
}

/** Comprobante interno (spec §4.6): no es una factura y no trae costos. */
export interface Comprobante {
  negocio: { nombre: string; nit: string | null };
  idVenta: number;
  numero: number;
  fecha: string;
  /** Hora de registro (ISO 8601). */
  horaRegistro: string;
  cajero: { idUsuario: number; nombre: string };
  medioPago: MedioPago;
  lineas: LineaComprobante[];
  total: string;
  anulado: boolean;
}

/** `repetida` si el backend respondió 200: la venta ya estaba guardada con esa clave. */
export interface ResultadoVentaPos {
  comprobante: Comprobante;
  repetida: boolean;
}
