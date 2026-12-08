import {
  ALFABETO_CLAVE,
  generarClaveTemporal,
  LARGO_CLAVE_TEMPORAL,
} from './clave-temporal.util';

describe('generarClaveTemporal', () => {
  it('tiene el largo pedido y solo caracteres del alfabeto', () => {
    const clave = generarClaveTemporal();
    expect(clave.length).toBe(LARGO_CLAVE_TEMPORAL);
    for (const c of clave) expect(ALFABETO_CLAVE).toContain(c);
  });

  it('el alfabeto no tiene caracteres que se confunden al dictar', () => {
    for (const c of '0O1lI') expect(ALFABETO_CLAVE).not.toContain(c);
  });

  it('cumple la regla de la API: 8 a 72 bytes', () => {
    const bytes = new TextEncoder().encode(generarClaveTemporal()).length;
    expect(bytes).toBeGreaterThanOrEqual(8);
    expect(bytes).toBeLessThanOrEqual(72);
  });

  it('dos llamadas difieren', () => {
    expect(generarClaveTemporal()).not.toBe(generarClaveTemporal());
  });

  it('descarta los bytes de la cola (sin sesgo de módulo)', () => {
    const alfabeto = 'ABC'; // límite = 256 - 1 = 255: el byte 255 se descarta
    let llamadas = 0;
    const azar = (b: Uint8Array): Uint8Array => {
      llamadas++;
      b.fill(llamadas === 1 ? 255 : 1); // todo descartado la 1.ª vez, 'B' después
      return b;
    };
    expect(generarClaveTemporal(4, alfabeto, azar)).toBe('BBBB');
    expect(llamadas).toBe(2);
  });

  it('cada carácter del alfabeto sale con frecuencia parecida', () => {
    const cuentas = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      for (const c of generarClaveTemporal(12)) {
        cuentas.set(c, (cuentas.get(c) ?? 0) + 1);
      }
    }
    const esperado = (400 * 12) / ALFABETO_CLAVE.length;
    for (const c of ALFABETO_CLAVE) {
      expect(cuentas.get(c) ?? 0).toBeGreaterThan(esperado * 0.5);
      expect(cuentas.get(c) ?? 0).toBeLessThan(esperado * 1.6);
    }
  });
});
