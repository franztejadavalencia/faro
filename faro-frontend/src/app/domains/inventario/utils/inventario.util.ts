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
 * Una cantidad con coma decimal y los decimales que trae la API, sin recortar. Para las líneas de un ajuste, que no
 * traen la unidad del producto.
 */
export function cantidadSinUnidad(valor: string | null | undefined): string {
  if (!valor || !/^-?\d+(\.\d+)?$/.test(valor)) return '—';
  return valor.replace('.', ',');
}
