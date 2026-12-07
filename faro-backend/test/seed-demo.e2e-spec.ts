import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { Reloj } from '../src/common/reloj/reloj';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import {
  MES_CAMBIO_DE_REGIMEN,
  PRODUCTOS_DEMO,
} from '../src/database/seeds/demo/catalogo-demo';
import {
  ResumenDemo,
  sembrarDemo,
} from '../src/database/seeds/demo/escenario-demo';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import { claveAleatoria } from './utils/usuarios-de-prueba';

const HOY = '2026-12-10';
const MESES = [
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
  '2026-12',
];

interface FilaProducto {
  codigo: string;
  unidades: string;
  ventaNeta: string;
  margenContribucion: string;
  utilidadNeta: string;
}

/**
 * Seed de demostración (D17, decisión 60): corre el escenario completo sobre `faro_test` con un
 * `hoy` fijo y comprueba lo que promete la tarea: 6 meses cerrados con el cuadre OK, el mes actual
 * abierto y las historias del mockup en las cifras, mes por mes.
 */
describe('Seed de demostración (e2e)', () => {
  jest.setTimeout(600_000);
  let app: NestExpressApplication;
  let dataSource: DataSource;
  let resumen: ResumenDemo;
  const clave = claveAleatoria();
  const claveAdmin = claveAleatoria();
  let token: string;

  const http = () => request(app.getHttpServer());
  const en = (t: string) => ({ Authorization: `Bearer ${t}` });
  const login = (usuario: string, c: string) =>
    http().post('/api/auth/login').send({ usuario, clave: c });
  const productosDe = async (mes: string): Promise<FilaProducto[]> =>
    (
      await http()
        .get(`/api/analisis/estado-resultados?mes=${mes}`)
        .set(en(token))
        .expect(200)
    ).body.productos as FilaProducto[];

  beforeAll(async () => {
    const reloj = new RelojFijo(HOY);
    app = await crearApp([], { reloj });
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
    resumen = await sembrarDemo(app, app.get(Reloj) as RelojFijo, {
      hoy: HOY,
      clave,
      admin: { usuario: 'admin_demo', clave: claveAdmin, nombre: 'Admin Demo' },
    });
    token = (await login('demo', clave).expect(200)).body.token as string;
  });

  afterAll(async () => {
    await app.close();
  });

  it('7 meses: 6 cerrados y el actual abierto, con el cuadre OK en todos', async () => {
    expect(resumen.meses.map((m) => m.mes)).toEqual(MESES);
    expect(resumen.meses.map((m) => m.estado)).toEqual([
      ...Array(6).fill('CERRADO'),
      'PRELIMINAR',
    ]);
    const cierre = await http().get('/api/cierre').set(en(token)).expect(200);
    const estados = (cierre.body as { mes: string; estado: string }[]).filter(
      (m) => MESES.includes(m.mes),
    );
    expect(estados.filter((m) => m.estado === 'CERRADO')).toHaveLength(6);
    for (const mes of MESES) {
      const cuadre = await http()
        .get(`/api/contabilidad/cuadre?mes=${mes}`)
        .set(en(token))
        .expect(200);
      expect(cuadre.body.cuadra).toBe(true);
    }
    expect(resumen.documentos.ventas).toBeGreaterThan(300);
  });

  it('la leche se vende mucho y pierde: MC > 0 y UN < 0 en cada mes, antes y después del cambio de régimen', async () => {
    for (const mes of MESES.slice(0, 6)) {
      const leche = (await productosDe(mes)).find(
        (p) => p.codigo === 'LEC-001',
      )!;
      expect(Number(leche.margenContribucion)).toBeGreaterThan(0);
      expect(Number(leche.utilidadNeta)).toBeLessThan(0);
    }
  });

  it('el azúcar se vende bajo costo (MC < 0) en cada mes', async () => {
    for (const mes of MESES.slice(0, 6)) {
      const azucar = (await productosDe(mes)).find(
        (p) => p.codigo === 'AZU-001',
      )!;
      expect(Number(azucar.margenContribucion)).toBeLessThan(0);
    }
  });

  it('el producto sin rotación no vende; el aceite termina bajo el mínimo', async () => {
    for (const mes of MESES.slice(0, 6)) {
      const detergente = (await productosDe(mes)).find(
        (p) => p.codigo === 'DET-001',
      );
      expect(Number(detergente?.unidades ?? 0)).toBe(0);
    }
    const aceite = PRODUCTOS_DEMO.find((p) => p.codigo === 'ACE-001')!;
    expect(resumen.stock['ACE-001']).toBeLessThan(aceite.stockMinimo);
    expect(resumen.stock['DET-001']).toBe(30);
  });

  it('marca el cambio de Simplificado a General en el mes de la serie que toca, y solo en ese', async () => {
    const { body } = await http()
      .get('/api/analisis/dashboard?hasta=2026-12&meses=7')
      .set(en(token))
      .expect(200);
    const meses = body.meses as {
      mes: string;
      cambioDeRegimen: boolean;
      regimen: { codigo: string } | null;
    }[];
    expect(meses.filter((m) => m.cambioDeRegimen).map((m) => m.mes)).toEqual([
      MESES[MES_CAMBIO_DE_REGIMEN],
    ]);
    expect(meses.map((m) => m.regimen?.codigo)).toEqual([
      'SIMPLIFICADO',
      'SIMPLIFICADO',
      'SIMPLIFICADO',
      'GENERAL',
      'GENERAL',
      'GENERAL',
      'GENERAL',
    ]);
  });

  it('hay mermas y dos anulaciones en el mes actual, en la bitácora del negocio', async () => {
    const tipos = await dataSource.query<{ tipo: string; n: number }[]>(
      `SELECT tipo, count(*)::int AS n FROM ajuste_inventario GROUP BY tipo`,
    );
    expect(tipos.find((t) => t.tipo === 'MERMA')!.n).toBeGreaterThan(10);
    const anulaciones = await dataSource.query<
      { detalle: { documento: string } }[]
    >(
      `SELECT detalle FROM bitacora WHERE evento = 'ANULACION_DOCUMENTO' ORDER BY id_bitacora`,
    );
    expect(anulaciones.map((a) => a.detalle.documento).sort()).toEqual([
      'COMPRA',
      'VENTA',
    ]);
  });

  it('usuarios: el dueño y el cajero entran con la clave de la demo; el admin queda sin 2FA configurada', async () => {
    expect((await login('demo', clave).expect(200)).body.estado).toBe('OK');
    const cajero = await login('cajero', clave).expect(200);
    expect(cajero.body.estado).toBe('OK');
    expect(cajero.body.usuario.debeCambiarClave).toBe(false);
    const admin = await login('admin_demo', claveAdmin).expect(200);
    expect(admin.body.estado).toBe('CONFIGURAR_2FA');
    expect(resumen.admin).toEqual({ resultado: 'creado', dosFactores: false });
    const dueno = await dataSource.query<{ totp_activo: boolean }[]>(
      `SELECT totp_activo FROM usuario WHERE usuario = 'demo'`,
    );
    expect(dueno[0].totp_activo).toBe(false);
  });

  it('se niega a sembrar otra vez', async () => {
    await expect(
      sembrarDemo(app, app.get(Reloj) as RelojFijo, {
        hoy: HOY,
        clave,
        admin: {
          usuario: 'admin_demo',
          clave: claveAdmin,
          nombre: 'Admin Demo',
        },
      }),
    ).rejects.toThrow(/ya existe/);
  });
});
