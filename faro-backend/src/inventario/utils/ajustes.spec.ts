import { Decimal } from 'decimal.js';
import {
  construidoDelAjuste,
  diferenciaDeConteo,
  errorDeCantidad,
  SIGNO_POR_TIPO,
} from './ajustes';

const d = (v: Decimal.Value) => new Decimal(v);

describe('Reglas de los ajustes (D8)', () => {
  it('el tipo da el signo; el CONTEO, la diferencia', () => {
    expect(SIGNO_POR_TIPO).toEqual({
      INICIAL: 1,
      SOBRANTE: 1,
      MERMA: -1,
      ROTURA: -1,
      VENCIMIENTO: -1,
      CONTEO: null,
    });
  });

  it.each([
    [
      'más de lo que hay: entra la diferencia',
      '12',
      '10',
      { signo: 1, cantidad: '2' },
    ],
    ['menos: sale la diferencia', '7.5', '10', { signo: -1, cantidad: '2.5' }],
    ['contado 0: sale todo', '0', '3', { signo: -1, cantidad: '3' }],
  ])('conteo (decisión 199): %s', (_caso, contada, stock, esperado) => {
    const r = diferenciaDeConteo(d(contada), d(stock));
    expect({ signo: r?.signo, cantidad: r?.cantidad.toString() }).toEqual(
      esperado,
    );
  });

  it('conteo igual al stock: sin línea', () => {
    expect(diferenciaDeConteo(d('4.000'), d(4))).toBeNull();
  });

  it('un producto por UNIDAD se mueve en cantidades enteras', () => {
    expect(errorDeCantidad({ nombre: 'Pan', unidad: 'UNIDAD' }, d('1.5'))).toBe(
      '«Pan» se cuenta por unidad: la cantidad debe ser entera.',
    );
    expect(
      errorDeCantidad({ nombre: 'Pan', unidad: 'UNIDAD' }, d(2)),
    ).toBeNull();
    expect(
      errorDeCantidad({ nombre: 'Azúcar', unidad: 'KILOGRAMO' }, d('1.5')),
    ).toBeNull();
  });

  it('el asiento del inicial es Inventario / Capital; el de una merma, Pérdidas / Inventario', () => {
    const inicial = construidoDelAjuste({
      numero: 1,
      tipo: 'INICIAL',
      lineas: [{ idProducto: 5, signo: 1, valor: d(60) }],
    });
    expect(inicial.lineas.map((l) => l.cuenta)).toEqual([
      { codigoSistema: 'INVENTARIO' },
      { codigoSistema: 'CAPITAL' },
    ]);
    const merma = construidoDelAjuste({
      numero: 2,
      tipo: 'MERMA',
      lineas: [{ idProducto: 5, signo: -1, valor: d(10) }],
    });
    expect(merma.lineas.map((l) => l.cuenta)).toEqual([
      { codigoSistema: 'PERDIDAS_INVENTARIO' },
      { codigoSistema: 'INVENTARIO' },
    ]);
  });

  it('un ajuste de valor cero no tiene líneas de asiento (decisión 191)', () => {
    expect(
      construidoDelAjuste({
        numero: 3,
        tipo: 'SOBRANTE',
        lineas: [{ idProducto: 5, signo: 1, valor: d(0) }],
      }).lineas,
    ).toEqual([]);
  });
});
