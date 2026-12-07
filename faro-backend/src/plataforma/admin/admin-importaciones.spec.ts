import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * El admin de plataforma no ve datos comerciales (spec §2; revisión de D15): nada de
 * `plataforma/admin/` importa un módulo comercial ni llama a `EstadoResultadosService.delMes` ni a
 * `CuadreService.delMes`.
 */
const COMERCIALES = [
  'compras',
  'ventas',
  'inventario',
  'contabilidad',
  'cierre',
  'analisis',
  'catalogo',
  'gastos',
];

function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return ruta.endsWith('.ts') && !ruta.endsWith('.spec.ts') ? [ruta] : [];
  });
}

describe('plataforma/admin no toca lo comercial', () => {
  const fuentes = archivos(__dirname).map((ruta) => ({
    ruta,
    texto: readFileSync(ruta, 'utf8'),
  }));
  const importaciones = fuentes.flatMap(({ ruta, texto }) =>
    [...texto.matchAll(/from\s+'([^']+)'/g)].map((m) => ({
      ruta,
      origen: m[1],
    })),
  );

  it('hay archivos que revisar', () => {
    expect(fuentes.length).toBeGreaterThan(5);
    expect(importaciones.length).toBeGreaterThan(10);
  });

  it.each(COMERCIALES)('no importa del módulo %s', (modulo) => {
    const malos = importaciones.filter(
      ({ origen }) =>
        origen.startsWith(`@${modulo}/`) ||
        new RegExp(`(^|/)\\.\\./(\\.\\./)*${modulo}/`).test(origen),
    );
    expect(malos).toEqual([]);
  });

  it('no llama a delMes de análisis ni del cuadre', () => {
    const malos = fuentes.filter(({ texto }) => /\.delMes\(/.test(texto));
    expect(malos.map((f) => f.ruta)).toEqual([]);
  });
});
