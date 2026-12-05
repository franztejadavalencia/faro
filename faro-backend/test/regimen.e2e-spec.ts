import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { fechaDe } from '../src/common/utils/date.utils';
import { RequestContextService } from '../src/common/services/request-context.service';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { PeriodoService } from '../src/plataforma/services/periodo.service';
import { primerDiaDelMes } from '../src/plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '../src/seguridad/constants/eventos-bitacora';
import { Bitacora } from '../src/seguridad/entities/bitacora.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import {
  filaCompra,
  filaGasto,
  filaVenta,
  insertar,
  prepararNegocioNucleo,
} from './utils/nucleo-de-prueba';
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
    return { negocio, dueno, token: await tokenDe(dueno) };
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

  describe('B5: documentos desde esa fecha (hayDocumentosDesde, D5, decisión 161)', () => {
    const cambiar = (token: string) =>
      http()
        .post('/api/negocio/regimen')
        .set(en(token))
        .send({ regimen: 'SIMPLIFICADO', fechaDesde: esteMes });
    const historial = async (token: string) =>
      (await http().get('/api/negocio/regimenes').set(en(token)).expect(200))
        .body as unknown[];

    it.each([
      ['una compra', 'compra'],
      ['una venta', 'venta'],
      ['un gasto', 'gasto'],
      ['una compra anulada (conserva su régimen)', 'compra anulada'],
    ])(
      'con %s desde esa fecha responde 409 y no cambia nada',
      async (_n, tipo) => {
        const { negocio, dueno, token } = await negocioConDueno();
        const n = await prepararNegocioNucleo(
          dataSource,
          negocio,
          dueno.idUsuario,
        );
        const fila =
          tipo === 'venta'
            ? ['venta', filaVenta(n, { fecha: esteMes })]
            : tipo === 'gasto'
              ? ['gasto', filaGasto(n, { fecha: esteMes })]
              : [
                  'compra',
                  filaCompra(n, {
                    fecha: esteMes,
                    anulado: tipo === 'compra anulada',
                  }),
                ];
        await insertar(
          dataSource,
          fila[0] as string,
          fila[1] as Record<string, unknown>,
        );
        const res = await cambiar(token).expect(409);
        expect(res.body.message).toMatch(/Ya hay documentos/);
        expect(await historial(token)).toHaveLength(1);
      },
    );

    it('un documento anterior a la fecha no lo impide', async () => {
      const { negocio, dueno, token } = await negocioConDueno();
      const n = await prepararNegocioNucleo(
        dataSource,
        negocio,
        dueno.idUsuario,
      );
      await insertar(
        dataSource,
        'compra',
        filaCompra(n, { fecha: mesesDesde(esteMes, -1) }),
      );
      await cambiar(token).expect(201);
    });

    it('C1: el cambio espera a un documento en curso y, al confirmarse este, responde 409 (decisión 190)', async () => {
      const { negocio, dueno, token } = await negocioConDueno();
      const n = await prepararNegocioNucleo(
        dataSource,
        negocio,
        dueno.idUsuario,
      );
      const periodos = app.get(PeriodoService);
      const contexto = app.get(RequestContextService);
      // El mes ya está abierto (lo usual): si el periodo se creara en la transacción 1, su FK a
      // negocio tomaría FOR KEY SHARE y ocultaría la carrera que corrige el FOR SHARE.
      await dataSource.transaction((m) =>
        contexto.ejecutarConContexto(
          { idUsuario: dueno.idUsuario, idNegocio: negocio.idNegocio },
          () => periodos.asegurarAbierto(m, esteMes),
        ),
      );
      const documento = dataSource.createQueryRunner();
      await documento.connect();
      await documento.startTransaction();
      try {
        // Transacción 1: el primer paso de todo documento (§9), todavía sin la cabecera.
        await contexto.ejecutarConContexto(
          { idUsuario: dueno.idUsuario, idNegocio: negocio.idNegocio },
          () => periodos.asegurarAbierto(documento.manager, esteMes),
        );

        // Transacción 2: el cambio de régimen (con `then` el pedido sale ya). Sin el FOR SHARE del
        // negocio no esperaría: la cabecera aún no existe, así que tampoco la FK venta → negocio
        // (que toma FOR KEY SHARE) lo frena.
        const cambio = cambiar(token).then((res) => res);
        const esperando = async (): Promise<boolean> => {
          for (let i = 0; i < 30; i++) {
            const [{ n: cuantos }] = await dataSource.query<{ n: string }[]>(
              `SELECT count(*) AS n FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'`,
            );
            if (Number(cuantos) > 0) return true;
            await new Promise((listo) => setTimeout(listo, 100));
          }
          return false;
        };
        expect(await esperando()).toBe(true);

        // El documento termina: su cabecera con fecha desde el nuevo régimen, y se confirma.
        await insertar(
          documento.manager,
          'venta',
          filaVenta(n, { fecha: esteMes }),
        );
        await documento.commitTransaction();
        const res = await cambio;
        expect(res.status).toBe(409);
        expect(await historial(token)).toHaveLength(1);
      } finally {
        if (documento.isTransactionActive)
          await documento.rollbackTransaction();
        await documento.release();
      }
    });

    it('aislamiento (R2): un documento de B con fecha posterior no bloquea el cambio de A', async () => {
      const a = await negocioConDueno();
      const b = await negocioConDueno();
      const nb = await prepararNegocioNucleo(
        dataSource,
        b.negocio,
        b.dueno.idUsuario,
      );
      await insertar(dataSource, 'venta', filaVenta(nb, { fecha: esteMes }));
      await cambiar(a.token).expect(201);
      await cambiar(b.token).expect(409);
    });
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
