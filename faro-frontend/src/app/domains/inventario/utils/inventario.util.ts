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

/** Ruta del documento, solo si su pantalla existe (el ajuste y la compra; las ventas llegan en V5 y V6). */
export function rutaDeDocumento(documento: DocumentoKardex): string[] | null {
  switch (documento.tipo) {
    case 'AJUSTE_INVENTARIO':
      return ['/ajustes-inventario', String(documento.id)];
    case 'COMPRA':
      return ['/compras', String(documento.id)];
    default:
      return null;
  }
}
