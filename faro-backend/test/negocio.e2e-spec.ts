import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { fechaDe } from '../src/common/utils/date.utils';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { primerDiaDelMes } from '../src/plataforma/utils/fechas-periodo';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

/** Desplaza `AAAA-MM-01` en `meses` (puede ser negativo). */
function mesesDesde(dia1: string, meses: number): string {
  const [anio, mes] = dia1.split('-').map(Number);
  const indice = anio * 12 + (mes - 1) + meses;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}-01`;
}

/** Datos del negocio y catálogo de regímenes (D1, respuesta 7). */
describe('Negocio (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  let negocioA: Negocio;
  let negocioB: Negocio;
  let tokenA: string;
  let tokenB: string;
  let tokenEmpleadoA: string;
  // Hora real: estas rutas no dependen de un día fijo.
  const esteMes = primerDiaDelMes(fechaDe(new Date()));
  const inicioA = mesesDesde(esteMes, -3);

  const http = () => request(app.getHttpServer());
  const en = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tokenDe = async (u: UsuarioDePrueba): Promise<string> =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;

  beforeAll(async () => {
    app = await crearApp();
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
    negocioA = await crearNegocioDePrueba(dataSource, 'Tienda A', {
      fechaInicio: inicioA,
      metodoValuacion: 'PEPS',
    });
    negocioB = await crearNegocioDePrueba(dataSource, 'Tienda B');
    tokenA = await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: negocioA }),
    );
    tokenB = await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: negocioB }),
    );
    tokenEmpleadoA = await tokenDe(
      await crearUsuarioDePrueba(dataSource, {
        negocio: negocioA,
        rol: 'EMPLEADO',
      }),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET devuelve el negocio de la sesión con su régimen vigente', async () => {
    const res = await http().get('/api/negocio').set(en(tokenA)).expect(200);
    expect(res.body).toEqual({
      idNegocio: negocioA.idNegocio,
      nombre: 'Tienda A',
      nit: null,
      metodoValuacion: 'PEPS',
      criterioProrrateo: 'PORCENTAJE_VENTAS',
      fechaInicio: inicioA,
      regimenVigente: {
        codigo: 'GENERAL',
        nombre: 'Régimen General',
        factura: true,
        tasaIva: '0.1300',
        tasaIt: '0.0300',
        fechaDesde: inicioA,
      },
    });
  });

  it('el régimen vigente es el de mayor fecha_desde <= hoy', async () => {
    const regimen = async (codigo: string) =>
      (
        await dataSource.query<{ id_regimen: number }[]>(
          `SELECT id_regimen FROM regimen_tributario WHERE codigo = $1`,
          [codigo],
        )
      )[0].id_regimen;
    await dataSource.query(
      `INSERT INTO negocio_regimen (id_negocio, id_regimen, fecha_desde) VALUES
         ($1, $2, $3), ($1, $4, $5)`,
      [
        negocioA.idNegocio,
        await regimen('SIMPLIFICADO'),
        esteMes,
        await regimen('GENERAL'),
        mesesDesde(esteMes, 1),
      ],
    );
    const res = await http().get('/api/negocio').set(en(tokenA)).expect(200);
    expect(res.body.regimenVigente).toEqual(
      expect.objectContaining({
        codigo: 'SIMPLIFICADO',
        factura: false,
        tasaIva: '0.0000',
        fechaDesde: esteMes,
      }),
    );
  });

  it('PATCH cambia nombre, NIT y criterio; nit null lo borra', async () => {
    const res = await http()
      .patch('/api/negocio')
      .set(en(tokenA))
      .send({
        nombre: '  Tienda A2 ',
        nit: '1020304050',
        criterioProrrateo: 'UNIDADES',
      })
      .expect(200);
    expect(res.body).toEqual(
      expect.objectContaining({
        nombre: 'Tienda A2',
        nit: '1020304050',
        criterioProrrateo: 'UNIDADES',
        metodoValuacion: 'PEPS',
      }),
    );
    await http()
      .patch('/api/negocio')
      .set(en(tokenA))
      .send({ nit: null })
      .expect(200);
    const fila = await dataSource
      .getRepository(Negocio)
      .findOneByOrFail({ idNegocio: negocioA.idNegocio });
    expect(fila.nit).toBeNull();
  });

  it.each([
    ['metodoValuacion', 'PPP'],
    ['fechaInicio', '2026-01-01'],
  ])('PATCH con %s (fijo) → 400 y no cambia nada', async (campo, valor) => {
    await http()
      .patch('/api/negocio')
      .set(en(tokenA))
      .send({ [campo]: valor })
      .expect(400);
    const fila = await dataSource
      .getRepository(Negocio)
      .findOneByOrFail({ idNegocio: negocioA.idNegocio });
    expect(fila.metodoValuacion).toBe('PEPS');
    expect(fila.fechaInicio).toBe(inicioA);
  });

  it('PATCH con un NIT con letras → 400', async () => {
    await http()
      .patch('/api/negocio')
      .set(en(tokenA))
      .send({ nit: '12AB34' })
      .expect(400);
  });

  it('aislamiento: B ve y edita solo su negocio', async () => {
    await http()
      .patch('/api/negocio')
      .set(en(tokenB))
      .send({ nombre: 'Otra B' })
      .expect(200);
    const a = await http().get('/api/negocio').set(en(tokenA)).expect(200);
    const b = await http().get('/api/negocio').set(en(tokenB)).expect(200);
    expect(a.body.idNegocio).toBe(negocioA.idNegocio);
    expect(a.body.nombre).toBe('Tienda A2');
    expect(b.body.idNegocio).toBe(negocioB.idNegocio);
    expect(b.body.nombre).toBe('Otra B');
  });

  it('el empleado sin permiso de negocio recibe 403', async () => {
    await http().get('/api/negocio').set(en(tokenEmpleadoA)).expect(403);
    await http()
      .patch('/api/negocio')
      .set(en(tokenEmpleadoA))
      .send({ nombre: 'X' })
      .expect(403);
  });

  it('GET /api/regimenes-tributarios devuelve el catálogo con sesión', async () => {
    const res = await http()
      .get('/api/regimenes-tributarios')
      .set(en(tokenEmpleadoA))
      .expect(200);
    expect(res.body).toEqual([
      {
        codigo: 'GENERAL',
        nombre: 'Régimen General',
        factura: true,
        tasaIva: '0.1300',
        tasaIt: '0.0300',
      },
      {
        codigo: 'SIMPLIFICADO',
        nombre: 'Régimen Simplificado',
        factura: false,
        tasaIva: '0.0000',
        tasaIt: '0.0000',
      },
    ]);
  });

  it('GET /api/regimenes-tributarios es público: sin token responde 200 y la misma forma (V1a)', async () => {
    const conSesion = await http()
      .get('/api/regimenes-tributarios')
      .set(en(tokenEmpleadoA))
      .expect(200);
    const sinSesion = await http()
      .get('/api/regimenes-tributarios')
      .expect(200);
    expect(sinSesion.body).toEqual(conSesion.body);
    expect(sinSesion.body).toHaveLength(2);
  });

  it('un token inválido tampoco bloquea el catálogo público', async () => {
    await http()
      .get('/api/regimenes-tributarios')
      .set('Authorization', 'Bearer basura')
      .expect(200);
  });
});
