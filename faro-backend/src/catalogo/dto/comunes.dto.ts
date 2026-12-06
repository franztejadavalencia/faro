export const recortar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Un booleano que llega como texto en la consulta (`?incluirInactivos=true`). */
export const aBooleano = ({ value }: { value: unknown }): unknown =>
  value === 'true' || value === true ? true : value === 'false' ? false : value;

export const MensajeNumero = {
  monto: 'Debe ser un monto positivo con hasta 2 decimales (ej. "12.50").',
  cantidad:
    'Debe ser una cantidad positiva con hasta 3 decimales (ej. "3.000").',
  porcentaje: 'Debe ser un porcentaje con hasta 2 decimales (ej. "33.33").',
  costo: 'Debe ser un costo positivo con hasta 4 decimales (ej. "3.3333").',
} as const;
