import { Decimal } from 'decimal.js';
import { errorDeProrrateo, ProductoAProrratear, prorratear } from './prorrateo';

const d = (v: Decimal.Value) => new Decimal(v);
const prod = (
  idProducto: number,
  idLinea: number,
  ventaNeta: Decimal.Value,
  unidades: Decimal.Value,
): ProductoAProrratear => ({
  idProducto,
  idLinea,
  ventaNeta: d(ventaNeta),
  unidades: d(unidades),
});
const textos = (r: ReturnType<typeof prorratear>) => ({
  asignado: Object.fromEntries(
    [...r.asignado.entries()].map(([id, v]) => [id, v.toFixed(2)]),
  ),
  sinAsignar: r.sinAsignar.toFixed(2),
});
/** Σ G_i + sin asignar = G exacto. */
const cuadra = (r: ReturnType<typeof prorratear>, g: Decimal.Value) =>
  [...r.asignado.values()]
    .reduce((s, v) => s.plus(v), r.sinAsignar)
    .equals(d(g));

// Tres productos: dos de la línea 1 y uno de la línea 2; el 3 no vendió.
const PRODUCTOS = [
  prod(1, 1, '100', '3'),
  prod(2, 1, '200', '1'),
  prod(3, 2, '0', '0'),
];

describe('prorratear (spec §5.4)', () => {
  it('% de ventas: G × VN_i / Σ VN, al centavo con mayor resto', () => {
    const r = prorratear({
      gasto: d(100),
      criterio: 'PORCENTAJE_VENTAS',
      productos: PRODUCTOS,
      porcentajes: [],
    });
    // 33,333… y 66,666…: el centavo va a la de mayor fracción.
    expect(textos(r)).toEqual({
      asignado: { 1: '33.33', 2: '66.67', 3: '0.00' },
      sinAsignar: '0.00',
    });
    expect(cuadra(r, 100)).toBe(true);
  });

  it('unidades: G × unidades_i / Σ unidades; un regalo (VN 0) con unidades sí recibe', () => {
    const r = prorratear({
      gasto: d('10.01'),
      criterio: 'UNIDADES',
      productos: [...PRODUCTOS, prod(4, 2, '0', '2')],
      porcentajes: [],
    });
    expect(textos(r).asignado).toEqual({
      1: '5.00',
      2: '1.67',
      3: '0.00',
      4: '3.34',
    });
    expect(cuadra(r, '10.01')).toBe(true);
  });

  it('manual por línea: G × % de la línea y dentro por VN', () => {
    const r = prorratear({
      gasto: d(90),
      criterio: 'MANUAL_LINEA',
      productos: [...PRODUCTOS, prod(5, 2, '50', '1')],
      porcentajes: [
        { idLinea: 1, porcentaje: d('60') },
        { idLinea: 2, porcentaje: d('40') },
      ],
    });
    // Línea 1: 54 → 18 y 36; línea 2: 36 → todo al 5 (el 3 no vendió).
    expect(textos(r)).toEqual({
      asignado: { 1: '18.00', 2: '36.00', 3: '0.00', 5: '36.00' },
      sinAsignar: '0.00',
    });
  });

  it('decisión 217: la parte de una línea sin ventas o sin productos queda sin asignar', () => {
    const r = prorratear({
      gasto: d(100),
      criterio: 'MANUAL_LINEA',
      productos: PRODUCTOS,
      porcentajes: [
        { idLinea: 1, porcentaje: d('50') },
        { idLinea: 2, porcentaje: d('30') }, // sin ventas
        { idLinea: 9, porcentaje: d('20') }, // sin productos
      ],
    });
    expect(textos(r)).toEqual({
      asignado: { 1: '16.67', 2: '33.33', 3: '0.00' },
      sinAsignar: '50.00',
    });
    expect(cuadra(r, 100)).toBe(true);
  });

  it('una línea con 0 % (fuera del juego) no recibe nada', () => {
    const r = prorratear({
      gasto: d(10),
      criterio: 'MANUAL_LINEA',
      productos: [prod(1, 1, '5', '1'), prod(2, 2, '5', '1')],
      porcentajes: [{ idLinea: 1, porcentaje: d('100') }],
    });
    expect(textos(r).asignado).toEqual({ 1: '10.00', 2: '0.00' });
  });

  it('un mes sin ventas: todo G sin asignar, con cualquier criterio', () => {
    for (const criterio of ['PORCENTAJE_VENTAS', 'UNIDADES'] as const) {
      const r = prorratear({
        gasto: d('45.50'),
        criterio,
        productos: [prod(3, 2, '0', '0')],
        porcentajes: [],
      });
      expect(textos(r)).toEqual({
        asignado: { 3: '0.00' },
        sinAsignar: '45.50',
      });
    }
    const vacio = prorratear({
      gasto: d(0),
      criterio: 'PORCENTAJE_VENTAS',
      productos: [],
      porcentajes: [],
    });
    expect(textos(vacio)).toEqual({ asignado: {}, sinAsignar: '0.00' });
  });

  it('muchos productos con centavos: Σ G_i = G exacto', () => {
    const muchos = Array.from({ length: 7 }, (_, i) =>
      prod(i + 1, 1, '3.33', '1'),
    );
    const r = prorratear({
      gasto: d('0.10'),
      criterio: 'PORCENTAJE_VENTAS',
      productos: muchos,
      porcentajes: [],
    });
    expect(cuadra(r, '0.10')).toBe(true);
    expect([...r.asignado.values()].every((v) => v.lte('0.02'))).toBe(true);
  });

  it('manual que no suma 100 → error (decisión 143); los otros criterios no miran los porcentajes', () => {
    const mal = [{ idLinea: 1, porcentaje: d('60') }];
    expect(errorDeProrrateo('MANUAL_LINEA', mal)).toContain('no está completo');
    expect(errorDeProrrateo('MANUAL_LINEA', [])).toContain('no está completo');
    expect(errorDeProrrateo('UNIDADES', mal)).toBeNull();
    expect(() =>
      prorratear({
        gasto: d(1),
        criterio: 'MANUAL_LINEA',
        productos: PRODUCTOS,
        porcentajes: mal,
      }),
    ).toThrow('no está completo');
  });
});
