import { MODULOS } from '@shared/constants/modulos';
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

/** Ruta del documento que movió el stock: el ajuste, la compra y la venta tienen su pantalla. */
export function rutaDeDocumento(documento: DocumentoKardex): string[] {
  switch (documento.tipo) {
    case 'AJUSTE_INVENTARIO':
      return ['/ajustes-inventario', String(documento.id)];
    case 'COMPRA':
      return ['/compras', String(documento.id)];
    case 'VENTA':
      return ['/ventas', String(documento.id)];
  }
}

/** El módulo que hay que poder ver para abrir el documento: si no, el kardex lo muestra como texto (V9). */
export function moduloDeDocumento(documento: DocumentoKardex): string {
  switch (documento.tipo) {
    case 'AJUSTE_INVENTARIO':
      return MODULOS.AJUSTES_INVENTARIO;
    case 'COMPRA':
      return MODULOS.COMPRAS;
    case 'VENTA':
      return MODULOS.VENTAS;
  }
}
