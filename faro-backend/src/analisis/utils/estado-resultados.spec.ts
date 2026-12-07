import { Decimal } from 'decimal.js';
import {
  armarEstadoResultados,
  armarRanking,
  FilaDeProducto,
} from './estado-resultados';

const d = (v: string) => new Decimal(v);

const fila = (
  idProducto: number,
  idLinea: number,
  vn: string,
  cv: string,
  perdida: string,
  gasto: string,
  codigo = `P${idProducto}`,
): FilaDeProducto => {
  const mc = d(vn).minus(cv).minus(perdida);
  return {
    idProducto,
    codigo,
    nombre: `Producto ${idProducto}`,
    idLinea,
    unidades: d('2'),
    ventaNeta: d(vn),
    costoVenta: d(cv),
    perdidaInventario: d(perdida),
    margenContribucion: mc,
    gastoAsignado: d(gasto),
    utilidadNeta: mc.minus(gasto),
  };
};

const lineas = new Map([
  [1, 'Bebidas'],
  [2, 'Abarrotes'],
]);

describe('armarEstadoResultados', () => {
  // MC: 20, 10, −5, 0; G 30 con 4 sin asignar.
  const productos = [
    fila(1, 1, '50', '30', '0', '10'), // MC 20, UN 10
    fila(2, 1, '30', '15', '5', '12'), // MC 10, UN −2
    fila(3, 2, '10', '15', '0', '4'), // MC −5, UN −9
    fila(4, 2, '0', '0', '0', '0'), // regalo: MC 0, UN 0
  ];
  const e = armarEstadoResultados({
    productos,
    nombresDeLineas: lineas,
    gastoTotal: d('30'),
    gastoSinAsignar: d('4'),
  });

  it('ordena por línea y por código, con el resultado de cada producto', () => {
    expect(e.productos.map((p) => [p.nombreLinea, p.codigo])).toEqual([
      ['Abarrotes', 'P3'],
      ['Abarrotes', 'P4'],
      ['Bebidas', 'P1'],
      ['Bebidas', 'P2'],
    ]);
    expect(e.productos.map((p) => p.resultado)).toEqual([
      'PIERDE',
      'NEUTRO',
      'GANA',
      'PIERDE',
    ]);
  });

  it('MC% = MC / VN y null con VN 0', () => {
    const porCodigo = Object.fromEntries(
      e.productos.map((p) => [p.codigo, p.mcPorcentaje]),
    );
    expect(porCodigo.P1?.toFixed(2)).toBe('40.00');
    expect(porCodigo.P3?.toFixed(2)).toBe('-50.00');
    expect(porCodigo.P4).toBeNull();
  });

  it('la línea es la suma de sus productos', () => {
    const bebidas = e.lineas.find((l) => l.idLinea === 1)!;
    expect(bebidas).toMatchObject({
      nombre: 'Bebidas',
      cantidadProductos: 2,
      resultado: 'GANA',
    });
    expect(bebidas.ventaNeta.toFixed(2)).toBe('80.00');
    expect(bebidas.margenContribucion.toFixed(2)).toBe('30.00');
    expect(bebidas.gastoAsignado.toFixed(2)).toBe('22.00');
    expect(bebidas.utilidadNeta.toFixed(2)).toBe('8.00');
    expect(bebidas.mcPorcentaje?.toFixed(2)).toBe('37.50');
    const abarrotes = e.lineas.find((l) => l.idLinea === 2)!;
    expect(abarrotes.resultado).toBe('PIERDE');
    expect(abarrotes.utilidadNeta.toFixed(2)).toBe('-9.00');
  });

  it('los totales: Σ UN − sin asignar = Σ MC − G', () => {
    const t = e.totales;
    expect(t.margenContribucion.toFixed(2)).toBe('25.00');
    expect(t.utilidadNeta.toFixed(2)).toBe('-1.00');
    expect(t.resultadoNegocio.toFixed(2)).toBe('-5.00');
    expect(
      t.resultadoNegocio.eq(t.margenContribucion.minus(t.gastoTotal)),
    ).toBe(true);
    expect(t.resultado).toBe('PIERDE');
    expect(t.gastoAsignado.plus(t.gastoSinAsignar).eq(t.gastoTotal)).toBe(true);
  });

  it('sin ventas: todo G sin asignar, resultado negativo y MC% null', () => {
    const vacio = armarEstadoResultados({
      productos: [],
      nombresDeLineas: new Map(),
      gastoTotal: d('45.50'),
      gastoSinAsignar: d('45.50'),
    });
    expect(vacio.lineas).toEqual([]);
    expect(vacio.totales.mcPorcentaje).toBeNull();
    expect(vacio.totales.resultadoNegocio.toFixed(2)).toBe('-45.50');
    expect(vacio.totales.resultado).toBe('PIERDE');
  });

  it('un resultado exactamente 0 es NEUTRO', () => {
    const cero = armarEstadoResultados({
      productos: [fila(1, 1, '10', '5', '0', '5')],
      nombresDeLineas: lineas,
      gastoTotal: d('5'),
      gastoSinAsignar: d('0'),
    });
    expect(cero.totales.resultado).toBe('NEUTRO');
  });
});

describe('armarRanking', () => {
  const filas = [
    fila(1, 1, '50', '30', '0', '10'), // UN 10
    fila(2, 1, '30', '15', '5', '12'), // UN −2
    fila(3, 2, '10', '15', '0', '4'), // UN −9
    fila(4, 2, '0', '0', '0', '0'), // UN 0
    fila(5, 2, '40', '20', '0', '10', 'A5'), // UN 10 (empata con P1)
    fila(6, 1, '20', '10', '0', '5'), // UN 5
  ];
  const clave = (f: FilaDeProducto) => f.codigo;

  it('gana de mayor a menor (empate por código) y pierde de menor a mayor; UN 0 no entra', () => {
    const r = armarRanking(filas, clave, 10);
    expect(r.gana.map((x) => [x.posicion, x.fila.codigo])).toEqual([
      [1, 'A5'],
      [2, 'P1'],
      [3, 'P6'],
    ]);
    expect(r.pierde.map((x) => [x.posicion, x.fila.codigo])).toEqual([
      [1, 'P3'],
      [2, 'P2'],
    ]);
  });

  it('respeta el límite en cada lista', () => {
    const r = armarRanking(filas, clave, 1);
    expect(r.gana.map((x) => x.fila.codigo)).toEqual(['A5']);
    expect(r.pierde.map((x) => x.fila.codigo)).toEqual(['P3']);
  });

  it('no muta la entrada', () => {
    const copia = [...filas];
    armarRanking(filas, clave, 3);
    expect(filas).toEqual(copia);
  });
});
