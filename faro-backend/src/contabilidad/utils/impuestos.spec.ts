import { Decimal } from 'decimal.js';
import { redondearMonto } from '@common/utils/math.utils';
import {
  desglosarImpuestos,
  LineaADesglosar,
  repartirPorMayorResto,
  Tasas,
  tasasDelDocumento,
} from './impuestos';

const d = (v: Decimal.Value) => new Decimal(v);
const GENERAL = { tasaIva: d('0.1300'), tasaIt: d('0.0300') };
const SIMPLIFICADO = { tasaIva: d(0), tasaIt: d(0) };
const VENTA_GENERAL: Tasas = { iva: d('0.13'), it: d('0.03') };
const linea = (bruto: Decimal.Value): LineaADesglosar => ({
  bruto: d(bruto),
  descuento: d(0),
});
const textos = (valores: readonly Decimal[]) =>
  valores.map((v) => v.toFixed(2));

/** PRNG de 32 bits con semilla (mulberry32): el test de propiedades es reproducible. */
function generador(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('tasasDelDocumento (spec §5.1)', () => {
  it.each([
    ['VENTA', GENERAL, false, '0.13', '0.03'],
    ['VENTA', SIMPLIFICADO, false, '0', '0'],
    ['COMPRA', GENERAL, true, '0.13', '0'],
    ['COMPRA', GENERAL, false, '0', '0'],
    ['COMPRA', SIMPLIFICADO, false, '0', '0'],
    ['GASTO', GENERAL, true, '0.13', '0'],
    ['GASTO', GENERAL, false, '0', '0'],
    ['GASTO', SIMPLIFICADO, false, '0', '0'],
  ] as const)(
    '%s con %o y factura %s → IVA %s, IT %s',
    (operacion, regimen, conFactura, iva, it) => {
      const tasas = tasasDelDocumento(operacion, regimen, conFactura);
      expect(tasas.iva.equals(iva)).toBe(true);
      expect(tasas.it.equals(it)).toBe(true);
    },
  );
});

describe('desglosarImpuestos (decisiones 172, 173 y 192)', () => {
  it('venta General de 100: IVA 13, IT 3 y neto 84', () => {
    const r = desglosarImpuestos([linea(100)], VENTA_GENERAL);
    expect(textos([r.totalIva, r.totalIt, r.totalNeto])).toEqual([
      '13.00',
      '3.00',
      '84.00',
    ]);
    expect(textos([r.lineas[0].iva, r.lineas[0].it, r.lineas[0].neto])).toEqual(
      ['13.00', '3.00', '84.00'],
    );
  });

  it('compra con factura de 100: IVA 13 y costo 87; sin factura o Simplificado: 100', () => {
    const conFactura = desglosarImpuestos(
      [linea(100)],
      tasasDelDocumento('COMPRA', GENERAL, true),
    );
    expect(textos([conFactura.totalIva, conFactura.totalNeto])).toEqual([
      '13.00',
      '87.00',
    ]);
    for (const tasas of [
      tasasDelDocumento('COMPRA', GENERAL, false),
      tasasDelDocumento('COMPRA', SIMPLIFICADO, false),
    ]) {
      const r = desglosarImpuestos([linea(100)], tasas);
      expect(textos([r.totalIva, r.totalIt, r.totalNeto])).toEqual([
        '0.00',
        '0.00',
        '100.00',
      ]);
    }
  });

  it('centavos: 3 líneas de 33,33 redondean sobre el total y reparten el centavo', () => {
    const r = desglosarImpuestos(
      [linea('33.33'), linea('33.33'), linea('33.33')],
      VENTA_GENERAL,
    );
    // IVA: 99,99 × 0,13 = 12,9987 → 13,00; cada línea 4,3329 → 4,33 y el centavo a la primera.
    expect(textos(r.lineas.map((l) => l.iva))).toEqual([
      '4.34',
      '4.33',
      '4.33',
    ]);
    // IT: 2,9997 → 3,00; cada línea 0,9999 → 0,99 y un centavo a cada una.
    expect(textos(r.lineas.map((l) => l.it))).toEqual(['1.00', '1.00', '1.00']);
    expect(textos(r.lineas.map((l) => l.neto))).toEqual([
      '27.99',
      '28.00',
      '28.00',
    ]);
    expect(textos([r.totalBruto, r.totalIva, r.totalIt, r.totalNeto])).toEqual([
      '99.99',
      '13.00',
      '3.00',
      '83.99',
    ]);
  });

  it('el descuento reduce la base del impuesto', () => {
    const r = desglosarImpuestos(
      [{ bruto: d(110), descuento: d(10) }],
      VENTA_GENERAL,
    );
    expect(
      textos([r.totalDescuento, r.totalIva, r.totalIt, r.totalNeto]),
    ).toEqual(['10.00', '13.00', '3.00', '84.00']);
  });

  it('muchas líneas chicas (decisión 173): 100 líneas de 0,03 → IVA 0,39, ninguna a más de 1 centavo', () => {
    const lineas = Array.from({ length: 100 }, () => linea('0.03'));
    const r = desglosarImpuestos(lineas, { iva: d('0.13'), it: d(0) });
    expect(r.totalIva.toFixed(2)).toBe('0.39');
    r.lineas.forEach((l, i) => {
      expect(l.iva.minus(d('0.03').times('0.13')).abs().lte('0.01')).toBe(true);
      // Empate en todas: el orden de la línea decide.
      expect(l.iva.toFixed(2)).toBe(i < 39 ? '0.01' : '0.00');
    });
  });

  it('líneas de 0,01 (decisión 192): IVA en las 1 a 13, IT en las 14 a 16 y ningún neto negativo', () => {
    const lineas = Array.from({ length: 100 }, () => linea('0.01'));
    const r = desglosarImpuestos(lineas, VENTA_GENERAL);
    expect(textos([r.totalIva, r.totalIt])).toEqual(['0.13', '0.03']);
    r.lineas.forEach((l, i) => {
      expect(l.iva.toFixed(2)).toBe(i < 13 ? '0.01' : '0.00');
      expect(l.it.toFixed(2)).toBe(i >= 13 && i < 16 ? '0.01' : '0.00');
      expect(l.neto.isNegative()).toBe(false);
    });
  });

  it('sin líneas: todo en 0', () => {
    const r = desglosarImpuestos([], VENTA_GENERAL);
    expect(r.lineas).toEqual([]);
    expect(r.totalNeto.isZero()).toBe(true);
  });

  it('rechaza un descuento mayor que el bruto o montos con más de 2 decimales', () => {
    expect(() =>
      desglosarImpuestos([{ bruto: d(5), descuento: d(6) }], VENTA_GENERAL),
    ).toThrow('descuento');
    expect(() => desglosarImpuestos([linea('1.001')], VENTA_GENERAL)).toThrow(
      '2 decimales',
    );
  });

  it('propiedades con semilla: 1 000 documentos al azar', () => {
    const azar = generador(20261205);
    const entero = (max: number) => 1 + Math.floor(azar() * max);
    for (let doc = 0; doc < 1000; doc++) {
      const tasas: Tasas =
        azar() < 0.5
          ? VENTA_GENERAL
          : { iva: d(azar() < 0.5 ? '0.13' : 0), it: d(0) };
      // Mitad de los documentos con líneas de centavos, mitad con montos comunes.
      const tope = azar() < 0.5 ? 5 : 50000;
      const lineas = Array.from({ length: entero(30) }, () =>
        linea(d(entero(tope)).div(100)),
      );
      const r = desglosarImpuestos(lineas, tasas);
      const base = lineas.reduce((s, l) => s.plus(l.bruto), d(0));

      expect(r.totalIva.equals(redondearMonto(base.times(tasas.iva)))).toBe(
        true,
      );
      expect(r.totalIt.equals(redondearMonto(base.times(tasas.it)))).toBe(true);
      r.lineas.forEach((l) => {
        expect(l.iva.minus(l.bruto.times(tasas.iva)).abs().lte('0.01')).toBe(
          true,
        );
        expect(l.it.minus(l.bruto.times(tasas.it)).abs().lte('0.01')).toBe(
          true,
        );
        expect(l.neto.isNegative()).toBe(false);
        expect(l.neto.equals(l.bruto.minus(l.iva).minus(l.it))).toBe(true);
      });
      expect(r.totalNeto.equals(base.minus(r.totalIva).minus(r.totalIt))).toBe(
        true,
      );
    }
  });
});

describe('repartirPorMayorResto', () => {
  it('trunca y da los centavos a la mayor fracción; a igual fracción, al orden', () => {
    const r = repartirPorMayorResto(
      [d('1.004'), d('1.008'), d('1.008')],
      d('3.02'),
    );
    expect(textos(r)).toEqual(['1.00', '1.01', '1.01']);
  });

  it('salta la línea que no puede recibir y da el centavo a la siguiente', () => {
    const r = repartirPorMayorResto(
      [d('0.009'), d('0.005')],
      d('0.01'),
      (i) => i !== 0,
    );
    expect(textos(r)).toEqual(['0.00', '0.01']);
  });

  it.each([
    ['un exacto negativo', [d('-1')], d(0)],
    ['un total con más de 2 decimales', [d(1)], d('1.001')],
    ['un total menor que los truncados', [d('1.009')], d('0.99')],
    ['más centavos que líneas', [d('1.001')], d('1.02')],
  ])('lanza con %s', (_caso, exactos, total) => {
    expect(() => repartirPorMayorResto(exactos, total)).toThrow();
  });

  it('lanza si ninguna línea puede recibir el centavo', () => {
    expect(() =>
      repartirPorMayorResto([d('0.005')], d('0.01'), () => false),
    ).toThrow('sin línea');
  });
});
