import { DocumentoKardex } from '../models/inventario.model';

const NOMBRES_DOCUMENTO: Record<DocumentoKardex['tipo'], string> = {
  COMPRA: 'Compra',
  VENTA: 'Venta',
  AJUSTE_INVENTARIO: 'Ajuste',
};

/** «Compra 12», «Venta 40», «Ajuste 3». */
export function etiquetaDeDocumento(documento: DocumentoKardex): string {
  return `${NOMBRES_DOCUMENTO[documento.tipo]} ${documento.numero}`;
}

/** Ruta del documento, solo si su pantalla existe (hoy, el ajuste; compras y ventas llegan en V4 y V5). */
export function rutaDeDocumento(documento: DocumentoKardex): string[] | null {
  return documento.tipo === 'AJUSTE_INVENTARIO'
    ? ['/ajustes-inventario', String(documento.id)]
    : null;
}

/**
 * Una cantidad del stock o del kardex con coma decimal y los decimales que trae la API. Estos endpoints no
 * envían la unidad del producto, así que no se puede recortar a entero por «Unidad» (ver `cantidadLegible`).
 */
export function cantidadDeStock(valor: string | null | undefined): string {
  if (!valor || !/^-?\d+(\.\d+)?$/.test(valor)) return '—';
  return valor.replace('.', ',');
}
