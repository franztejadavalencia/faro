import { Column, ColumnOptions, JoinColumn } from 'typeorm';
import { decimalTransformer } from './decimal.transformer';

type Extra = Omit<
  ColumnOptions,
  'type' | 'precision' | 'scale' | 'transformer'
>;

/** Monto en Bs: `numeric(14,2)` como `Decimal` (decisión 28). */
export const ColumnaMonto = (name: string, extra: Extra = {}) =>
  Column({
    name,
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: decimalTransformer,
    ...extra,
  });

/** Costo o precio unitario: `numeric(14,4)` como `Decimal`. */
export const ColumnaCosto = (name: string, extra: Extra = {}) =>
  Column({
    name,
    type: 'numeric',
    precision: 14,
    scale: 4,
    transformer: decimalTransformer,
    ...extra,
  });

/** Cantidad: `numeric(12,3)` como `Decimal`. */
export const ColumnaCantidad = (name: string, extra: Extra = {}) =>
  Column({
    name,
    type: 'numeric',
    precision: 12,
    scale: 3,
    transformer: decimalTransformer,
    ...extra,
  });

/**
 * FK compuesta (decisión 169): `columnas` va de la columna local a la propiedad de la entidad
 * destino. TypeORM pide el mismo `foreignKeyConstraintName` en cada elemento (aprendido en D4).
 */
export const JoinColumnCompuesta = (
  nombre: string,
  columnas: Record<string, string>,
) =>
  JoinColumn(
    Object.entries(columnas).map(([name, referencedColumnName]) => ({
      name,
      referencedColumnName,
      foreignKeyConstraintName: nombre,
    })),
  );

/** `'A', 'B'` para el `IN (...)` de un `@Check`. */
export const listaSql = (valores: readonly (string | number)[]): string =>
  valores.map((v) => (typeof v === 'number' ? String(v) : `'${v}'`)).join(', ');
