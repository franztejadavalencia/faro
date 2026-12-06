import { Decimal } from 'decimal.js';
import { armarCuadre, CuentaDelCuadre, MovimientoDelMes } from './cuadre';

const d = (v: Decimal.Value) => new Decimal(v);
const t = (v: Decimal) => v.toFixed(2);

// Un plan como el de spec §5.8, con dos subcuentas de gasto bajo 5.2.1 (id 12).
const CUENTAS: CuentaDelCuadre[] = [
  { idCuenta: 1, tipo: 'ACTIVO', codigoSistema: 'CAJA', idCuentaPadre: null },
  {
    idCuenta: 3,
    tipo: 'ACTIVO',
    codigoSistema: 'CREDITO_FISCAL_IVA',
    idCuentaPadre: null,
  },
  {
    idCuenta: 4,
    tipo: 'ACTIVO',
    codigoSistema: 'INVENTARIO',
    idCuentaPadre: null,
  },
  {
    idCuenta: 5,
    tipo: 'PASIVO',
    codigoSistema: 'DEBITO_FISCAL_IVA',
    idCuentaPadre: null,
  },
  {
    idCuenta: 6,
    tipo: 'PASIVO',
    codigoSistema: 'IT_POR_PAGAR',
    idCuentaPadre: null,
  },
  {
    idCuenta: 7,
    tipo: 'PATRIMONIO',
    codigoSistema: 'CAPITAL',
    idCuentaPadre: null,
  },
  {
    idCuenta: 8,
    tipo: 'INGRESO',
    codigoSistema: 'VENTAS',
    idCuentaPadre: null,
  },
  {
    idCuenta: 9,
    tipo: 'INGRESO',
    codigoSistema: 'SOBRANTES',
    idCuentaPadre: null,
  },
  {
    idCuenta: 10,
    tipo: 'COSTO',
    codigoSistema: 'COSTO_VENTAS',
    idCuentaPadre: null,
  },
  {
    idCuenta: 11,
    tipo: 'COSTO',
    codigoSistema: 'PERDIDAS_INVENTARIO',
    idCuentaPadre: null,
  },
  {
    idCuenta: 12,
    tipo: 'GASTO',
    codigoSistema: 'GASTOS_OPERACION',
    idCuentaPadre: null,
  },
  {
    idCuenta: 13,
    tipo: 'GASTO',
    codigoSistema: 'IT_GASTO',
    idCuentaPadre: null,
  },
  { idCuenta: 20, tipo: 'GASTO', codigoSistema: null, idCuentaPadre: 12 },
  { idCuenta: 21, tipo: 'GASTO', codigoSistema: null, idCuentaPadre: 12 },
];

const mov = (
  idCuenta: number,
  idProducto: number | null,
  debe: Decimal.Value,
  haber: Decimal.Value,
): MovimientoDelMes => ({
  idCuenta,
  idProducto,
  debe: d(debe),
  haber: d(haber),
});

/** El mes de spec §5.9: venta General de 100 con costo 60 del producto 1, merma y sobrante del 2, gasto 87/13. */
const MES = [
  // venta: Caja 100, IT 3 [1] / Ventas 87 [1], DF 13, IT por pagar 3; costo 60 [1] / Inventario 60 [1]
  mov(1, null, 100, 0),
  mov(13, 1, 3, 0),
  mov(8, 1, 0, 87),
  mov(5, null, 0, 13),
  mov(6, null, 0, 3),
  mov(10, 1, 60, 0),
  mov(4, 1, 0, 60),
  // merma 5 y sobrante 2 del producto 2
  mov(11, 2, 5, 0),
  mov(4, 2, 2, 5),
  mov(9, 2, 0, 2),
  // gasto con factura: subcuenta 87, CF 13 / Caja 100; otro sin factura 50
  mov(20, null, 87, 0),
  mov(3, null, 13, 0),
  mov(21, null, 50, 0),
  mov(1, null, 0, 150),
];

describe('armarCuadre (spec §5.10, decisión 213)', () => {
  const cuadre = armarCuadre({
    cuentas: CUENTAS,
    movimientos: MES,
    inventario: [
      { idProducto: 1, saldo: d(40) },
      { idProducto: 2, saldo: d(17) },
    ],
    kardex: [
      { idProducto: 1, valor: d(40) },
      { idProducto: 2, valor: d(17) },
    ],
  });

  it('por producto: VN = Ventas − IT, CV, pérdida = Pérdidas − Sobrantes y MC', () => {
    expect(
      cuadre.porProducto.map((p) => [
        p.idProducto,
        t(p.ventaNeta),
        t(p.costoVenta),
        t(p.perdidaInventario),
        t(p.margenContribucion),
      ]),
    ).toEqual([
      [1, '84.00', '60.00', '0.00', '24.00'],
      [2, '0.00', '0.00', '3.00', '-3.00'],
    ]);
  });

  it('G es Σ de las subcuentas de 5.2.1: el IT (5.2.2) no suma a G', () => {
    expect(t(cuadre.gastos)).toBe('137.00');
  });

  it('las tres igualdades cuadran; Σ MC − G = ingresos − costos − gastos', () => {
    // ingresos 87 + 2; costos 60 + 5; gastos 3 + 87 + 50 → −116
    expect(t(cuadre.resultadoContable)).toBe('-116.00');
    expect(t(cuadre.resultado.utilidadProductos)).toBe('-116.00');
    expect(cuadre.ventas).toMatchObject({ cuadra: true });
    expect(t(cuadre.ventas.cuenta)).toBe('87.00');
    expect(cuadre.inventario.cuadra).toBe(true);
    expect(cuadre.cuadra).toBe(true);
  });

  it('A1: un producto sin movimientos en el mes con un descuadre anterior aparece en diferencias', () => {
    const descuadrado = armarCuadre({
      cuentas: CUENTAS,
      movimientos: MES,
      inventario: [
        { idProducto: 1, saldo: d(40) },
        { idProducto: 2, saldo: d(17) },
        { idProducto: 9, saldo: d(5) },
      ],
      kardex: [
        { idProducto: 1, valor: d(40) },
        { idProducto: 2, valor: d(17) },
        { idProducto: 7, valor: d('1.50') },
      ],
    });
    expect(
      descuadrado.inventario.diferencias.map((x) => [
        x.idProducto,
        t(x.contable),
        t(x.kardex),
        t(x.diferencia),
      ]),
    ).toEqual([
      [7, '0.00', '1.50', '-1.50'],
      [9, '5.00', '0.00', '5.00'],
    ]);
    expect(descuadrado.inventario.cuadra).toBe(false);
    expect(descuadrado.cuadra).toBe(false);
    // Las otras dos igualdades no dependen del inventario.
    expect(descuadrado.ventas.cuadra && descuadrado.resultado.cuadra).toBe(
      true,
    );
  });

  it('una línea de un resultado sin producto ni 5.2.1 descuadra la igualdad 3', () => {
    const conOtra = armarCuadre({
      cuentas: [
        ...CUENTAS,
        {
          idCuenta: 30,
          tipo: 'INGRESO',
          codigoSistema: null,
          idCuentaPadre: null,
        },
      ],
      movimientos: [...MES, mov(30, null, 0, 10), mov(1, null, 10, 0)],
      inventario: [],
      kardex: [],
    });
    expect(conOtra.resultado.cuadra).toBe(false);
    expect(t(conOtra.resultadoContable)).toBe('-106.00');
  });

  it('un mes sin movimientos cuadra en cero', () => {
    const vacio = armarCuadre({
      cuentas: CUENTAS,
      movimientos: [],
      inventario: [],
      kardex: [],
    });
    expect(vacio.porProducto).toEqual([]);
    expect(vacio.cuadra).toBe(true);
  });
});
