import { Decimal } from 'decimal.js';
import { validarAsientoConstruido } from '@contabilidad/utils/reglas-asiento';
import {
  armarGasto,
  construidoDeGasto,
  errorDeOrigen,
  mesAnterior,
} from './gasto';

const d = (v: Decimal.Value) => new Decimal(v);
const CON_FACTURA = { iva: d('0.13'), it: d(0) };
const SIN_FACTURA = { iva: d(0), it: d(0) };
const texto = (g: { bruto: Decimal; iva: Decimal; neto: Decimal }) =>
  [g.bruto, g.iva, g.neto].map((v) => v.toFixed(2));

describe('armarGasto', () => {
  it('con factura: 100 → neto 87 e IVA 13 (spec §5.1)', () => {
    expect(texto(armarGasto(d(100), CON_FACTURA))).toEqual([
      '100.00',
      '13.00',
      '87.00',
    ]);
  });

  it('sin factura o Simplificado: el neto es lo pagado', () => {
    expect(texto(armarGasto(d('45.50'), SIN_FACTURA))).toEqual([
      '45.50',
      '0.00',
      '45.50',
    ]);
  });

  it('centavos: 33,33 → IVA 4,33 y neto 29,00', () => {
    expect(texto(armarGasto(d('33.33'), CON_FACTURA))).toEqual([
      '33.33',
      '4.33',
      '29.00',
    ]);
  });
});

describe('construidoDeGasto', () => {
  it('la subcuenta de la categoría (por idCuenta) y el crédito fiscal contra Bancos; cuadra', () => {
    const asiento = construidoDeGasto({
      numero: 3,
      descripcion: 'Alquiler',
      medioPago: 'BANCO',
      idCuentaGasto: 77,
      ...armarGasto(d(100), CON_FACTURA),
    });
    expect(asiento.glosa).toBe('Gasto N° 3 · Alquiler');
    expect(
      asiento.lineas.map((l) => [
        l.cuenta,
        l.debe.toFixed(2),
        l.haber.toFixed(2),
      ]),
    ).toEqual([
      [{ idCuenta: 77 }, '87.00', '0.00'],
      [{ codigoSistema: 'CREDITO_FISCAL_IVA' }, '13.00', '0.00'],
      [{ codigoSistema: 'BANCOS' }, '0.00', '100.00'],
    ]);
    expect(() => validarAsientoConstruido(asiento)).not.toThrow();
  });
});

describe('copia de recurrentes (decisiones 210 y 211)', () => {
  it('mesAnterior: el mes de antes, también en enero y en marzo', () => {
    expect(mesAnterior('2026-12-20')).toEqual({
      desde: '2026-11-01',
      hasta: '2026-11-30',
    });
    expect(mesAnterior('2027-01-05')).toEqual({
      desde: '2026-12-01',
      hasta: '2026-12-31',
    });
    expect(mesAnterior('2028-03-31')).toEqual({
      desde: '2028-02-01',
      hasta: '2028-02-29',
    });
  });

  it('errorDeOrigen: vigente, recurrente y del mes anterior', () => {
    const origen = {
      numero: 5,
      fecha: '2026-11-28',
      esRecurrente: true,
      anulado: false,
    };
    expect(errorDeOrigen(origen, '2026-12-03')).toBeNull();
    expect(errorDeOrigen({ ...origen, anulado: true }, '2026-12-03')).toContain(
      'anulado',
    );
    expect(
      errorDeOrigen({ ...origen, esRecurrente: false }, '2026-12-03'),
    ).toContain('no es recurrente');
    expect(errorDeOrigen(origen, '2027-01-03')).toContain('2026-12');
    expect(errorDeOrigen(origen, '2026-11-30')).toContain('2026-10');
  });
});
