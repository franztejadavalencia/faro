import { Decimal } from 'decimal.js';
import { redondearCosto } from '@common/utils/math.utils';
import {
  AsignacionPEPS,
  CapaPEPS,
  consumirLotesPEPS,
  costoPromedioDe,
  entradaPEPS,
  entradaPPP,
  moverSaldo,
  reponerLotesPEPS,
  Saldo,
  salidaPPP,
  StockInsuficienteError,
} from './valuacion';

const d = (v: Decimal.Value) => new Decimal(v);
const VACIO: Saldo = { cantidad: d(0), valor: d(0), costoPromedio: d(0) };
const texto = (s: Saldo) => [
  s.cantidad.toString(),
  s.valor.toFixed(2),
  s.costoPromedio.toFixed(4),
];

/** PRNG de 32 bits con semilla (mulberry32), como en `impuestos.spec.ts`. */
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

let siguienteLote = 1;
const capa = (cantidad: Decimal.Value, valor: Decimal.Value): CapaPEPS => ({
  idLote: siguienteLote++,
  ...entradaPEPS({
    cantidad: d(cantidad),
    valor: d(valor),
    costoUnitario: redondearCosto(d(valor).div(cantidad)),
  }),
});

describe('PPP (decisiones 29 y 196)', () => {
  it('secuencia obligatoria (§5): costos que no dividen exacto terminan en stock 0 y valor 0,00', () => {
    let saldo = entradaPPP(VACIO, { cantidad: d(3), valor: d('10.00') });
    expect(texto(saldo)).toEqual(['3', '10.00', '3.3333']);
    const salidas: Decimal[] = [];
    let s = salidaPPP(saldo, d(1));
    salidas.push(s.valor);
    saldo = s.saldo;
    expect(texto(saldo)).toEqual(['2', '6.67', '3.3350']);
    saldo = entradaPPP(saldo, { cantidad: d(7), valor: d('20.01') });
    expect(texto(saldo)).toEqual(['9', '26.68', '2.9644']);
    s = salidaPPP(saldo, d(4));
    salidas.push(s.valor);
    saldo = s.saldo;
    s = salidaPPP(saldo, d(5));
    salidas.push(s.valor);
    saldo = s.saldo;
    expect(salidas.map((v) => v.toFixed(2))).toEqual([
      '3.33',
      '11.86',
      '14.82',
    ]);
    expect(texto(saldo)).toEqual(['0', '0.00', '2.9640']);
    expect(salidas.reduce((a, v) => a.plus(v), d(0)).toFixed(2)).toBe('30.01');
  });

  it('el empate de la decisión 179: valor 1,00 y cantidad 32 dan 0,0313', () => {
    expect(costoPromedioDe(d(32), d('1.00'), d(0)).toFixed(4)).toBe('0.0313');
  });

  it('con stock 0 conserva el último promedio', () => {
    const { saldo } = salidaPPP(
      entradaPPP(VACIO, { cantidad: d(2), valor: d('5.00') }),
      d(2),
    );
    expect(texto(saldo)).toEqual(['0', '0.00', '2.5000']);
  });

  it('tope (decisión 196): 1 000 u. por 0,06; salen 999 → 0,06 (no 0,10) y queda 1 u. con valor 0', () => {
    const saldo = entradaPPP(VACIO, { cantidad: d(1000), valor: d('0.06') });
    expect(saldo.costoPromedio.toFixed(4)).toBe('0.0001');
    const salida = salidaPPP(saldo, d(999));
    expect(salida.valor.toFixed(2)).toBe('0.06');
    expect(texto(salida.saldo)).toEqual(['1', '0.00', '0.0000']);
    expect(salidaPPP(salida.saldo, d(1)).valor.toFixed(2)).toBe('0.00');
  });

  it('stock insuficiente', () => {
    expect(() =>
      salidaPPP(entradaPPP(VACIO, { cantidad: d(1), valor: d(1) }), d('1.001')),
    ).toThrow(StockInsuficienteError);
  });

  it('decisión 194: entrada → salida → anular la salida → anular la entrada deja 0 y 0,00', () => {
    const conEntrada = entradaPPP(VACIO, { cantidad: d(3), valor: d('10.00') });
    const salida = salidaPPP(conEntrada, d(1));
    const sinSalida = moverSaldo(salida.saldo, d(1), salida.valor);
    expect(texto(sinSalida)).toEqual(texto(conEntrada));
    expect(texto(moverSaldo(sinSalida, d(-3), d('-10.00')))).toEqual([
      '0',
      '0.00',
      '3.3333',
    ]);
  });

  it('moverSaldo rechaza un saldo negativo o con valor sin cantidad', () => {
    const saldo = entradaPPP(VACIO, { cantidad: d(1), valor: d(1) });
    expect(() => moverSaldo(saldo, d(-2), d(-1))).toThrow('negativo');
    expect(() => moverSaldo(saldo, d(-1), d('-0.99'))).toThrow('sin cantidad');
  });
});

describe('PEPS (decisiones 29, 58 y 196)', () => {
  it('secuencia obligatoria: consumo por capas que termina en 0 y 0,00, con Σ salidas = Σ entradas', () => {
    let lotes = [capa(3, '10.00'), capa(7, '20.01')];
    const valores: string[] = [];
    for (const cantidad of [1, 4, 5]) {
      const consumo = consumirLotesPEPS(lotes, d(cantidad));
      valores.push(...consumo.asignaciones.map((a) => a.valor.toFixed(2)));
      lotes = lotes.map(
        (l) => consumo.lotes.find((t) => t.idLote === l.idLote) ?? l,
      );
    }
    // 1 del lote 1; 2 que agotan el lote 1 y 2 del lote 2 (cruza dos capas); 5 que agotan el lote 2.
    expect(valores).toEqual(['3.33', '6.67', '5.72', '14.29']);
    expect(
      lotes.every((l) => l.cantidadSaldo.isZero() && l.valorSaldo.isZero()),
    ).toBe(true);
    expect(valores.reduce((a, v) => a.plus(v), d(0)).toFixed(2)).toBe('30.01');
  });

  it('tope por lote: 1 000 u. por 0,06; salen 999 → 0,06 y el lote queda con 1 u. y valor 0', () => {
    const consumo = consumirLotesPEPS([capa(1000, '0.06')], d(999));
    expect(consumo.asignaciones[0].valor.toFixed(2)).toBe('0.06');
    expect(consumo.lotes[0].cantidadSaldo.toString()).toBe('1');
    expect(consumo.lotes[0].valorSaldo.toFixed(2)).toBe('0.00');
  });

  it('reponer devuelve a cada lote exactamente lo que se le tomó', () => {
    const lotes = [capa(3, '10.00'), capa(7, '20.01')];
    const consumo = consumirLotesPEPS(lotes, d(5));
    expect(reponerLotesPEPS(consumo.lotes, consumo.asignaciones)).toEqual(
      lotes,
    );
  });

  it('stock insuficiente y reponer de más', () => {
    expect(() => consumirLotesPEPS([capa(2, 1)], d(3))).toThrow(
      StockInsuficienteError,
    );
    const lote = capa(2, 1);
    expect(() =>
      reponerLotesPEPS(
        [lote],
        [
          {
            idLote: lote.idLote,
            cantidad: d(1),
            costoUnitario: d(0),
            valor: d(1),
          },
        ],
      ),
    ).toThrow('superaría');
  });
});

/**
 * Propiedades con semilla: 1 000 secuencias al azar de entradas, salidas y anulaciones de
 * salidas, en los dos métodos. Las invariantes son las de la base (`CHECK`s) y el cuadre de
 * spec §5.10. Sin `expect` dentro del bucle (es lento): `comprobar` lanza con la secuencia y el
 * paso.
 */
function comprobar(condicion: boolean, donde: string, regla: string): void {
  if (!condicion) throw new Error(`${donde}: ${regla}`);
}

describe('Propiedades de la valuación (semilla fija)', () => {
  it.each(['PPP', 'PEPS'] as const)('%s: 1 000 secuencias', (metodo) => {
    const azar = generador(metodo === 'PPP' ? 20261205 : 20261206);
    const entero = (max: number) => 1 + Math.floor(azar() * max);
    for (let n = 0; n < 1000; n++) {
      let saldo = VACIO;
      let lotes: CapaPEPS[] = [];
      let entradas = d(0);
      let salidas = d(0);
      const vigentes: {
        cantidad: Decimal;
        valor: Decimal;
        asignaciones: AsignacionPEPS[];
      }[] = [];
      for (let paso = 0; paso < 25; paso++) {
        const r = azar();
        if (r < 0.4 || saldo.cantidad.isZero()) {
          const cantidad = d(entero(20000)).div(1000);
          const valor = d(entero(azar() < 0.3 ? 10 : 100000)).div(100);
          saldo = entradaPPP(saldo, { cantidad, valor });
          if (metodo === 'PEPS') lotes.push(capa(cantidad, valor));
          entradas = entradas.plus(valor);
        } else if (r < 0.85) {
          const cantidad = Decimal.max(
            d('0.001'),
            saldo.cantidad.times(azar()).toDecimalPlaces(3, Decimal.ROUND_DOWN),
          );
          if (metodo === 'PPP') {
            const s = salidaPPP(saldo, cantidad);
            saldo = s.saldo;
            vigentes.push({ cantidad, valor: s.valor, asignaciones: [] });
            salidas = salidas.plus(s.valor);
          } else {
            const c = consumirLotesPEPS(lotes, cantidad);
            lotes = lotes.map(
              (l) => c.lotes.find((t) => t.idLote === l.idLote) ?? l,
            );
            const valor = c.asignaciones.reduce(
              (a, x) => a.plus(x.valor),
              d(0),
            );
            saldo = moverSaldo(saldo, cantidad.neg(), valor.neg());
            vigentes.push({ cantidad, valor, asignaciones: c.asignaciones });
            salidas = salidas.plus(valor);
          }
        } else if (vigentes.length > 0) {
          // Anular una salida al azar: vuelve con su misma cantidad y valor.
          const [anulada] = vigentes.splice(
            Math.floor(azar() * vigentes.length),
            1,
          );
          saldo = moverSaldo(saldo, anulada.cantidad, anulada.valor);
          if (metodo === 'PEPS')
            lotes = reponerLotesPEPS(lotes, anulada.asignaciones);
          salidas = salidas.minus(anulada.valor);
        }

        const donde = `secuencia ${n}, paso ${paso}`;
        comprobar(!saldo.valor.isNegative(), donde, 'valor negativo');
        comprobar(!saldo.cantidad.isNegative(), donde, 'cantidad negativa');
        comprobar(
          !saldo.cantidad.isZero() || saldo.valor.isZero(),
          donde,
          'valor sin cantidad',
        );
        comprobar(
          saldo.cantidad.isZero() ||
            saldo.costoPromedio.equals(
              redondearCosto(saldo.valor.div(saldo.cantidad)),
            ),
          donde,
          'promedio distinto de round(valor / cantidad, 4)',
        );
        comprobar(
          entradas.minus(salidas).equals(saldo.valor),
          donde,
          'Σ entradas − Σ salidas ≠ valor',
        );
        if (metodo === 'PEPS') {
          const enLotes = lotes.reduce((a, l) => a.plus(l.valorSaldo), d(0));
          const cantidadLotes = lotes.reduce(
            (a, l) => a.plus(l.cantidadSaldo),
            d(0),
          );
          comprobar(enLotes.equals(saldo.valor), donde, 'Σ lotes ≠ valor');
          comprobar(
            cantidadLotes.equals(saldo.cantidad),
            donde,
            'Σ cantidades de lotes ≠ cantidad',
          );
          for (const l of lotes) {
            comprobar(!l.valorSaldo.isNegative(), donde, 'lote negativo');
            comprobar(
              !l.cantidadSaldo.isZero() || l.valorSaldo.isZero(),
              donde,
              'lote con valor sin cantidad',
            );
          }
        }
      }
    }
  });
});
