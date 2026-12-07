import { PRODUCTOS_DEMO } from './catalogo-demo';

const producto = (codigo: string) =>
  PRODUCTOS_DEMO.find((p) => p.codigo === codigo)!;
const FORMATO_DECIMAL = /^\d+\.\d{2}$/;

describe('catálogo de la demostración: las historias son invariantes', () => {
  it('códigos únicos y montos con 2 decimales como texto', () => {
    expect(new Set(PRODUCTOS_DEMO.map((p) => p.codigo)).size).toBe(
      PRODUCTOS_DEMO.length,
    );
    for (const p of PRODUCTOS_DEMO) {
      expect(p.costo).toMatch(FORMATO_DECIMAL);
      expect(p.precio).toMatch(FORMATO_DECIMAL);
    }
  });

  it('el azúcar se vende bajo costo', () => {
    const azucar = producto('AZU-001');
    expect(Number(azucar.precio)).toBeLessThan(Number(azucar.costo));
    expect(azucar.ventasDia).toBeGreaterThan(0);
  });

  it('la leche es lo que más se vende en valor y deja margen en los dos regímenes (VN al 84 %)', () => {
    const leche = producto('LEC-001');
    expect(Number(leche.precio) * 0.84).toBeGreaterThan(Number(leche.costo));
    const valor = (p: (typeof PRODUCTOS_DEMO)[number]) =>
      p.ventasDia * Number(p.precio);
    const otros = PRODUCTOS_DEMO.filter((p) => p !== leche).map(valor);
    expect(valor(leche)).toBeGreaterThan(Math.max(...otros) * 0.9);
  });

  it('el producto sin rotación no vende ni se repone', () => {
    const sinRotacion = PRODUCTOS_DEMO.filter((p) => p.ventasDia === 0);
    expect(sinRotacion.map((p) => p.codigo)).toEqual(['DET-001']);
    expect(sinRotacion[0].reposicion).toBeNull();
    expect(sinRotacion[0].inicial).toBeGreaterThan(0);
  });

  it('el aceite se repone por debajo del stock mínimo: nunca sale de esa zona', () => {
    const aceite = producto('ACE-001');
    expect(aceite.reposicion!.objetivo).toBeLessThan(aceite.stockMinimo);
    expect(aceite.inicial).toBeGreaterThan(aceite.stockMinimo);
  });

  it('hay mermas en productos que existen, y el resto de los productos se repone', () => {
    expect(
      PRODUCTOS_DEMO.filter((p) => p.merma > 0).length,
    ).toBeGreaterThanOrEqual(3);
    for (const p of PRODUCTOS_DEMO.filter((x) => x.ventasDia > 0)) {
      expect(p.reposicion).not.toBeNull();
      expect(p.reposicion!.objetivo).toBeGreaterThan(p.reposicion!.umbral);
    }
  });
});
