import { crearGenerador, SEMILLA_DEMO } from './generador';

describe('generador de la demostración', () => {
  const tomar = (semilla: number, n = 20) => {
    const g = crearGenerador(semilla);
    return Array.from({ length: n }, () => g.siguiente());
  };

  it('es determinista: la misma semilla da la misma secuencia', () => {
    expect(tomar(SEMILLA_DEMO)).toEqual(tomar(SEMILLA_DEMO));
  });

  it('otra semilla da otra secuencia', () => {
    expect(tomar(SEMILLA_DEMO)).not.toEqual(tomar(SEMILLA_DEMO + 1));
  });

  it('siguiente() queda en [0, 1) y entero() en el rango pedido, extremos incluidos', () => {
    const g = crearGenerador(7);
    const vistos = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const x = g.siguiente();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = g.entero(3, 6);
      expect(Number.isInteger(n)).toBe(true);
      vistos.add(n);
    }
    expect([...vistos].sort()).toEqual([3, 4, 5, 6]);
  });

  it('uuid() tiene forma de UUID v4, se repite con la semilla y no se repite entre llamadas', () => {
    const a = crearGenerador(1);
    const b = crearGenerador(1);
    const uuids = Array.from({ length: 50 }, () => a.uuid());
    for (const u of uuids) {
      expect(u).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
    expect(new Set(uuids).size).toBe(50);
    expect(uuids[0]).toBe(b.uuid());
  });

  it('el código del escenario no usa Math.random ni la hora real', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('fs') as typeof import('fs');
    for (const archivo of [
      'escenario-demo.ts',
      'generador.ts',
      'catalogo-demo.ts',
    ]) {
      const texto = readFileSync(`${__dirname}/${archivo}`, 'utf8')
        .split('\n')
        .filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//'))
        .join('\n');
      expect(texto).not.toMatch(/Math\.random|Date\.now|new Date\(\)/);
    }
  });
});
