import { DataSource, EntityManager } from 'typeorm';
import { Negocio } from '../../src/plataforma/entities/negocio.entity';

/**
 * Filas del núcleo insertadas por SQL (D5): todavía no hay servicios de documentos. Cada función
 * trae valores por defecto válidos y los `extra` pisan columnas, para que un caso de prueba viole
 * **una** regla. `id_negocio` va siempre explícito.
 */
export type Fila = Record<string, unknown>;
type Ejecutor = DataSource | EntityManager;

/** `INSERT … RETURNING id_<tabla>` con parámetros. */
export async function insertar(
  ejecutor: Ejecutor,
  tabla: string,
  fila: Fila,
): Promise<number> {
  const columnas = Object.keys(fila);
  const marcas = columnas.map((_, i) => '$' + String(i + 1)).join(', ');
  const nombres = columnas.map((c) => '"' + c + '"').join(', ');
  const filas = await ejecutor.query<{ id: number }[]>(
    `INSERT INTO "${tabla}" (${nombres}) VALUES (${marcas}) RETURNING "id_${tabla}" AS id`,
    columnas.map((c) => fila[c]),
  );
  return filas[0].id;
}

let numero = 0;
/** Número de documento único en la corrida. */
export const siguienteNumero = (): number => ++numero;

/** Lo que un negocio de prueba necesita para armar documentos. */
export interface NegocioNucleo {
  idNegocio: number;
  idSucursal: number;
  idRegimen: number;
  idUsuario: number;
  idCategoriaGasto: number;
  idProducto: number;
  idProducto2: number;
  idProveedor: number;
  /** `codigo_sistema` → cuenta y si usa auxiliar de producto. */
  cuentas: Record<string, { idCuenta: number; usa: boolean }>;
}

/** Línea, dos productos y un proveedor; lee sucursal, régimen, categoría y cuentas del registro. */
export async function prepararNegocioNucleo(
  dataSource: DataSource,
  negocio: Negocio,
  idUsuario: number,
): Promise<NegocioNucleo> {
  const idNegocio = negocio.idNegocio;
  const uno = async <T>(sql: string): Promise<T> =>
    (await dataSource.query<T[]>(sql, [idNegocio]))[0];
  const { id_sucursal: idSucursal } = await uno<{ id_sucursal: number }>(
    'SELECT id_sucursal FROM sucursal WHERE id_negocio = $1 AND es_principal',
  );
  const { id_regimen: idRegimen } = await uno<{ id_regimen: number }>(
    'SELECT id_regimen FROM negocio_regimen WHERE id_negocio = $1 ORDER BY fecha_desde DESC LIMIT 1',
  );
  const { id_categoria_gasto: idCategoriaGasto } = await uno<{
    id_categoria_gasto: number;
  }>(
    'SELECT id_categoria_gasto FROM categoria_gasto WHERE id_negocio = $1 ORDER BY id_categoria_gasto LIMIT 1',
  );
  const idLinea = await insertar(dataSource, 'linea', {
    id_negocio: idNegocio,
    nombre: `Línea ${idNegocio}`,
  });
  const producto = (codigo: string) =>
    insertar(dataSource, 'producto', {
      id_negocio: idNegocio,
      id_linea: idLinea,
      codigo,
      nombre: codigo,
      precio_venta: 10,
    });
  const idProducto = await producto('P1');
  const idProducto2 = await producto('P2');
  const idPersona = await insertar(dataSource, 'persona', {
    id_negocio: idNegocio,
    tipo: 'JURIDICA',
    nombre: `Proveedor ${idNegocio}`,
  });
  const idProveedor = await insertar(dataSource, 'proveedor', {
    id_negocio: idNegocio,
    id_persona: idPersona,
  });
  const filas = await dataSource.query<
    { codigo_sistema: string; id_cuenta: number; usa: boolean }[]
  >(
    'SELECT codigo_sistema, id_cuenta, usa_auxiliar_producto AS usa FROM cuenta WHERE id_negocio = $1 AND codigo_sistema IS NOT NULL',
    [idNegocio],
  );
  const cuentas = Object.fromEntries(
    filas.map((f) => [f.codigo_sistema, { idCuenta: f.id_cuenta, usa: f.usa }]),
  );
  return {
    idNegocio,
    idSucursal,
    idRegimen,
    idUsuario,
    idCategoriaGasto,
    idProducto,
    idProducto2,
    idProveedor,
    cuentas,
  };
}

export const FECHA = '2026-12-01';

export const filaCompra = (n: NegocioNucleo, extra: Fila = {}): Fila => ({
  id_negocio: n.idNegocio,
  id_sucursal: n.idSucursal,
  numero: siguienteNumero(),
  fecha: FECHA,
  id_proveedor: n.idProveedor,
  id_regimen: n.idRegimen,
  con_factura: false,
  medio_pago: 'EFECTIVO',
  total_bruto: 100,
  total_descuento: 0,
  total_iva: 0,
  total_neto: 100,
  ...extra,
});

export const filaCompraDetalle = (
  n: NegocioNucleo,
  idCompra: number,
  extra: Fila = {},
): Fila => ({
  id_negocio: n.idNegocio,
  id_compra: idCompra,
  id_producto: n.idProducto,
  cantidad: 10,
  precio_unitario: 10,
  bruto: 100,
  descuento: 0,
  iva: 0,
  neto: 100,
  costo_unitario: 10,
  ...extra,
});

export const filaVenta = (n: NegocioNucleo, extra: Fila = {}): Fila => ({
  id_negocio: n.idNegocio,
  id_sucursal: n.idSucursal,
  numero: siguienteNumero(),
  fecha: FECHA,
  tipo: 'POS',
  id_usuario: n.idUsuario,
  id_regimen: n.idRegimen,
  medio_pago: 'EFECTIVO',
  total_bruto: 100,
  total_descuento: 0,
  total_iva: 0,
  total_it: 0,
  total_neto: 100,
  total_costo: 60,
  ...extra,
});

export const filaVentaDetalle = (
  n: NegocioNucleo,
  idVenta: number,
  extra: Fila = {},
): Fila => ({
  id_negocio: n.idNegocio,
  id_venta: idVenta,
  id_producto: n.idProducto,
  cantidad: 1,
  precio_unitario: 100,
  bruto: 100,
  descuento: 0,
  iva: 0,
  it: 0,
  neto: 100,
  costo: 60,
  ...extra,
});

export const filaGasto = (n: NegocioNucleo, extra: Fila = {}): Fila => ({
  id_negocio: n.idNegocio,
  id_sucursal: n.idSucursal,
  numero: siguienteNumero(),
  fecha: FECHA,
  id_categoria_gasto: n.idCategoriaGasto,
  descripcion: 'Alquiler',
  id_regimen: n.idRegimen,
  con_factura: false,
  medio_pago: 'EFECTIVO',
  bruto: 100,
  iva: 0,
  neto: 100,
  ...extra,
});

export const filaAjuste = (n: NegocioNucleo, extra: Fila = {}): Fila => ({
  id_negocio: n.idNegocio,
  id_sucursal: n.idSucursal,
  numero: siguienteNumero(),
  fecha: FECHA,
  tipo: 'MERMA',
  motivo: 'Prueba',
  ...extra,
});

export const filaAjusteDetalle = (
  n: NegocioNucleo,
  idAjuste: number,
  extra: Fila = {},
): Fila => ({
  id_negocio: n.idNegocio,
  id_ajuste_inventario: idAjuste,
  id_producto: n.idProducto,
  signo: -1,
  cantidad: 1,
  costo_unitario: 10,
  valor: 10,
  ...extra,
});

export const filaExistencia = (n: NegocioNucleo, extra: Fila = {}): Fila => ({
  id_negocio: n.idNegocio,
  id_producto: n.idProducto,
  id_sucursal: n.idSucursal,
  cantidad: 0,
  valor: 0,
  costo_promedio: 0,
  ...extra,
});

export const filaLote = (
  n: NegocioNucleo,
  idCompraDetalle: number,
  extra: Fila = {},
): Fila => ({
  id_negocio: n.idNegocio,
  id_producto: n.idProducto,
  id_sucursal: n.idSucursal,
  fecha: FECHA,
  id_compra_detalle: idCompraDetalle,
  cantidad_inicial: 10,
  costo_unitario: 10,
  valor_inicial: 100,
  cantidad_saldo: 10,
  valor_saldo: 100,
  ...extra,
});

export const filaKardex = (
  n: NegocioNucleo,
  idCompraDetalle: number,
  extra: Fila = {},
): Fila => ({
  id_negocio: n.idNegocio,
  id_producto: n.idProducto,
  id_sucursal: n.idSucursal,
  fecha: FECHA,
  tipo: 'ENTRADA',
  id_compra_detalle: idCompraDetalle,
  cantidad: 10,
  costo_unitario: 10,
  valor: 100,
  saldo_cantidad: 10,
  saldo_valor: 100,
  ...extra,
});

export const filaAsiento = (n: NegocioNucleo, extra: Fila = {}): Fila => ({
  id_negocio: n.idNegocio,
  numero: siguienteNumero(),
  fecha: FECHA,
  glosa: 'Prueba',
  tipo: 'AUTOMATICO',
  ...extra,
});

/** Línea de asiento en una cuenta por `codigo_sistema`; con auxiliar, lleva el producto. */
export const filaLinea = (
  n: NegocioNucleo,
  idAsiento: number,
  codigoSistema: string,
  lado: { debe?: number; haber?: number },
  extra: Fila = {},
): Fila => {
  const cuenta = n.cuentas[codigoSistema];
  return {
    id_negocio: n.idNegocio,
    id_asiento: idAsiento,
    id_cuenta: cuenta.idCuenta,
    usa_auxiliar_producto: cuenta.usa,
    id_producto: cuenta.usa ? n.idProducto : null,
    debe: lado.debe ?? 0,
    haber: lado.haber ?? 0,
    ...extra,
  };
};

/**
 * Un asiento cuadrado (Inventario al debe, Caja al haber) en su propia transacción, para que el
 * cuadre diferido no lo rechace al `COMMIT` (decisión 171).
 */
export async function asientoCuadrado(
  dataSource: DataSource,
  n: NegocioNucleo,
  extra: Fila,
  monto = 100,
): Promise<{ idAsiento: number; lineas: number[] }> {
  return dataSource.transaction(async (m) => {
    const idAsiento = await insertar(m, 'asiento', filaAsiento(n, extra));
    const lineas = [
      await insertar(
        m,
        'asiento_detalle',
        filaLinea(n, idAsiento, 'INVENTARIO', { debe: monto }),
      ),
      await insertar(
        m,
        'asiento_detalle',
        filaLinea(n, idAsiento, 'CAJA', { haber: monto }),
      ),
    ];
    return { idAsiento, lineas };
  });
}
