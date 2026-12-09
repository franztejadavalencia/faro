/** «Con factura N.º 123», «Con factura» o «Sin factura» (compras y gastos). */
export function textoDeFactura(documento: {
  conFactura: boolean;
  numeroFactura: string | null;
}): string {
  if (!documento.conFactura) return 'Sin factura';
  return documento.numeroFactura
    ? `Con factura N.º ${documento.numeroFactura}`
    : 'Con factura';
}
