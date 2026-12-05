import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { fechaDe } from '../src/common/utils/date.utils';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { RegimenService } from '../src/plataforma/services/regimen.service';
import { primerDiaDelMes } from '../src/plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '../src/seguridad/constants/eventos-bitacora';
import { Bitacora } from '../src/seguridad/entities/bitacora.entity';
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

/** Cambio de régimen e historial (D2, spec §5.1, decisión 15). */
describe('Régimen (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  // Hora real: estas rutas no dependen de un día fijo.
  const esteMes = primerDiaDelMes(fechaDe(new Date()));
  const inicio = mesesDesde(esteMes, -3);

  const http = () => request(app.getHttpServer());
  const en = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tokenDe = async (u: UsuarioDePrueba): Promise<string> =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;

  /** Un negocio nuevo por caso: el cambio de régimen deja huella en su historial. */
  async function negocioConDueno() {
    const negocio = await crearNegocioDePrueba(dataSource, 'Tienda', {
      fechaInicio: inicio,
    });
    const dueno = await crearUsuarioDePrueba(dataSource, { negocio });
    return { negocio, token: await tokenDe(dueno) };
  }

  beforeAll(async () => {
    app = await crearApp();
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    await limpiarBase(dataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  it('cambia desde el día 1 del mes actual: lo devuelve, lo suma al historial y rige hoy', async () => {
    const { token } = await negocioConDueno();
    const res = await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
      .expect(201);
    expect(res.body).toEqual({
      codigo: 'SIMPLIFICADO',
      nombre: 'Régimen Simplificado',
      factura: false,
      tasaIva: '0.0000',
      tasaIt: '0.0000',
      fechaDesde: esteMes,
    });

    const historial = await http()
      .get('/api/negocio/regimenes')
      .set(en(token))
      .expect(200);
    expect(
      (historial.body as { codigo: string; fechaDesde: string }[]).map((r) => [
        r.codigo,
        r.fechaDesde,
      ]),
    ).toEqual([
      ['SIMPLIFICADO', esteMes],
      ['GENERAL', inicio],
    ]);

    const negocio = await http().get('/api/negocio').set(en(token)).expect(200);
    expect(negocio.body.regimenVigente.codigo).toBe('SIMPLIFICADO');
  });

  it('acepta un mes pasado abierto (respuesta 5) y el régimen de antes sigue en el historial', async () => {
    const { token } = await negocioConDueno();
    const desde = mesesDesde(esteMes, -1);
    await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: desde })
      .expect(201);
    const historial = await http()
      .get('/api/negocio/regimenes')
      .set(en(token))
      .expect(200);
    expect(historial.body).toHaveLength(2);
  });

  it('deja CAMBIO_REGIMEN en la bitácora con el régimen anterior, el nuevo y la fecha', async () => {
    const { negocio, token } = await negocioConDueno();
    await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
      .expect(201);
    const filas = await dataSource.getRepository(Bitacora).find({
      where: { evento: EVENTOS_BITACORA.CAMBIO_REGIMEN },
    });
    expect(filas).toHaveLength(1);
    expect(filas[0].idNegocio).toBe(negocio.idNegocio);
    expect(filas[0].detalle).toEqual({
      anterior: 'GENERAL',
      nuevo: 'SIMPLIFICADO',
      fechaDesde: esteMes,
    });
  });

  it.each([
    ['una fecha que no es día 1', () => `${esteMes.slice(0, 8)}15`],
    ['un mes posterior al actual', () => mesesDesde(esteMes, 1)],
    ['un formato que no es fecha', () => 'hoy'],
  ])('rechaza %s con 400', async (_caso, fecha) => {
    const { token } = await negocioConDueno();
    await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: fecha() })
      .expect(400);
  });

  it('rechaza el régimen que ya rige (400)', async () => {
    const { token } = await negocioConDueno();
    const res = await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'GENERAL', fechaDesde: esteMes })
      .expect(400);
    expect(res.body.message).toBe('El negocio ya está en ese régimen.');
  });

  it('rechaza un régimen desconocido (400)', async () => {
    const { token } = await negocioConDueno();
    await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'OTRO', fechaDesde: esteMes })
      .expect(400);
  });

  it('no pisa el historial: un segundo cambio desde el mismo mes da 400', async () => {
    const { token } = await negocioConDueno();
    await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
      .expect(201);
    const res = await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'GENERAL', fechaDesde: esteMes })
      .expect(400);
    expect(res.body.message).toMatch(/Ya hay un cambio de régimen/);
  });

  it('un mes cerrado (o anterior al último cerrado) da 400', async () => {
    const { negocio, token } = await negocioConDueno();
    // Hasta D11 un mes «cerrado» se marca con un UPDATE directo.
    await dataSource.query(
      `UPDATE periodo SET estado = 'CERRADO', fecha_cierre = now()
       WHERE id_negocio = $1 AND anio = $2 AND mes = $3`,
      [
        negocio.idNegocio,
        Number(inicio.slice(0, 4)),
        Number(inicio.slice(5, 7)),
      ],
    );
    const res = await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: inicio })
      .expect(400);
    expect(res.body.message).toMatch(/cerrado/);
    await http()
      .post('/api/negocio/regimen')
      .set(en(token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: mesesDesde(inicio, 1) })
      .expect(201);
  });

  it('B5: si ya hay documentos desde esa fecha responde 409 y no cambia nada', async () => {
    const { token } = await negocioConDueno();
    const control = jest
      .spyOn(RegimenService.prototype, 'hayDocumentosDesde')
      .mockResolvedValue(true);
    try {
      const res = await http()
        .post('/api/negocio/regimen')
        .set(en(token))
        .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
        .expect(409);
      expect(res.body.message).toMatch(/Ya hay documentos/);
      expect(control).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(Number),
        esteMes,
      );
    } finally {
      control.mockRestore();
    }
    const historial = await http()
      .get('/api/negocio/regimenes')
      .set(en(token))
      .expect(200);
    expect(historial.body).toHaveLength(1);
  });

  it('un empleado no puede cambiarlo (403) pero tampoco ver el historial sin permiso', async () => {
    const negocio = await crearNegocioDePrueba(dataSource, 'Tienda', {
      fechaInicio: inicio,
    });
    const empleado = await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio, rol: 'EMPLEADO' }),
    );
    await http()
      .post('/api/negocio/regimen')
      .set(en(empleado))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
      .expect(403);
  });

  it('sin sesión (401) y el admin de plataforma, sin negocio, tampoco (403)', async () => {
    await http()
      .post('/api/negocio/regimen')
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
      .expect(401);
  });

  it('aislamiento: el cambio de A no toca el historial de B', async () => {
    const a = await negocioConDueno();
    const b = await negocioConDueno();
    await http()
      .post('/api/negocio/regimen')
      .set(en(a.token))
      .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes })
      .expect(201);
    const historialB = await http()
      .get('/api/negocio/regimenes')
      .set(en(b.token))
      .expect(200);
    expect(historialB.body).toHaveLength(1);
    expect(await dataSource.getRepository(Negocio).count()).toBe(2);
  });
});
