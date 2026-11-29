import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { crearApp } from './utils/crear-app';
import { ModuloDocumentoPrueba } from './utils/controlador-documento-prueba';
import { errorApi } from './utils/error-api';
import { limpiarBase } from './utils/limpiar-base';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
} from './utils/usuarios-de-prueba';

interface FilaPeriodo {
  id_periodo: number;
  anio: number;
  mes: number;
  estado: string;
}

/**
 * Periodos a demanda y correlativo (D1, decisiones 39 y 59): un documento de
 * prueba crea el periodo de su mes; se rechazan el mes cerrado, la fecha futura
 * y la anterior a `fecha_inicio`. Reloj fijo en el 15/05/2026.
 */
describe('Periodo y correlativo (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;

  const http = () => request(app.getHttpServer());
  const RUTA = '/api/prueba/documento';

  /** Negocio que empieza el 01/02/2026, con su dueño ya logueado. */
  async function negocioConToken(
    nombre: string,
  ): Promise<{ negocio: Negocio; token: string }> {
    const negocio = await crearNegocioDePrueba(dataSource, nombre, {
      fechaInicio: '2026-02-01',
    });
    const dueno = await crearUsuarioDePrueba(dataSource, { negocio });
    const login = await http()
      .post('/api/auth/login')
      .send({ usuario: dueno.usuario, clave: dueno.clave })
      .expect(200);
    return { negocio, token: login.body.token as string };
  }

  const documento = (token: string, cuerpo: Record<string, unknown>) =>
    http().post(RUTA).set('Authorization', `Bearer ${token}`).send(cuerpo);

  const periodos = (idNegocio: number) =>
    dataSource.query<FilaPeriodo[]>(
      `SELECT id_periodo, anio, mes, estado FROM periodo
       WHERE id_negocio = $1 ORDER BY anio, mes`,
      [idNegocio],
    );
  const ultimoNumero = async (idNegocio: number): Promise<number> => {
    const [fila] = await dataSource.query<{ ultimo_numero: number }[]>(
      `SELECT ultimo_numero FROM correlativo WHERE id_negocio = $1 AND tipo_documento = 'VENTA'`,
      [idNegocio],
    );
    return fila.ultimo_numero;
  };
  const cerrar = (idNegocio: number, anio: number, mes: number) =>
    dataSource.query(
      // El cierre real es de D11: aquí solo se marca el mes.
      `UPDATE periodo SET estado = 'CERRADO', fecha_cierre = now()
       WHERE id_negocio = $1 AND anio = $2 AND mes = $3`,
      [idNegocio, anio, mes],
    );
  const error400 = (message: string) =>
    errorApi(
      { statusCode: 400, message, error: 'Bad Request' },
      { metodo: 'POST', ruta: RUTA },
    );

  beforeAll(async () => {
    app = await crearApp([ModuloDocumentoPrueba], {
      reloj: new RelojFijo('2026-05-15'),
    });
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('crea el periodo a demanda', () => {
    let negocio: Negocio;
    let token: string;

    beforeAll(async () => {
      ({ negocio, token } = await negocioConToken('Tienda A'));
    });

    it('el registro deja solo el periodo del mes de fecha_inicio', async () => {
      expect(await periodos(negocio.idNegocio)).toEqual([
        expect.objectContaining({ anio: 2026, mes: 2, estado: 'ABIERTO' }),
      ]);
    });

    it('un documento de abril crea abril ABIERTO; otro de abril no crea otro', async () => {
      const primero = await documento(token, { fecha: '2026-04-10' }).expect(
        201,
      );
      expect(primero.body).toEqual(
        expect.objectContaining({ anio: 2026, mes: 4, numero: 1 }),
      );
      const segundo = await documento(token, { fecha: '2026-04-20' }).expect(
        201,
      );
      expect(segundo.body.idPeriodo).toBe(primero.body.idPeriodo);
      expect(segundo.body.numero).toBe(2);
      expect((await periodos(negocio.idNegocio)).map((p) => p.mes)).toEqual([
        2, 4,
      ]);
    });

    it('hoy (15/05) se acepta y mañana es futuro → 400', async () => {
      await documento(token, { fecha: '2026-05-15' }).expect(201);
      const res = await documento(token, { fecha: '2026-05-16' }).expect(400);
      expect(res.body).toEqual(
        error400('La fecha 16/05/2026 es posterior a hoy (15/05/2026).'),
      );
    });

    it('antes de fecha_inicio → 400 y no crea el periodo', async () => {
      const res = await documento(token, { fecha: '2026-01-31' }).expect(400);
      expect(res.body).toEqual(
        error400(
          'La fecha 31/01/2026 es anterior al inicio del negocio en FARO (01/02/2026).',
        ),
      );
      expect((await periodos(negocio.idNegocio)).map((p) => p.mes)).toEqual([
        2, 4, 5,
      ]);
    });

    it('una fecha inválida → 400', async () => {
      await documento(token, { fecha: '2026-02-30' }).expect(400);
    });

    it('un documento que revierte no deja hueco en el correlativo ni crea su periodo', async () => {
      const antes = await ultimoNumero(negocio.idNegocio);
      await documento(token, { fecha: '2026-03-05', fallar: true }).expect(400);
      expect(await ultimoNumero(negocio.idNegocio)).toBe(antes);
      expect((await periodos(negocio.idNegocio)).map((p) => p.mes)).toEqual([
        2, 4, 5,
      ]);
      const siguiente = await documento(token, { fecha: '2026-03-05' }).expect(
        201,
      );
      expect(siguiente.body.numero).toBe(antes + 1);
    });
  });

  describe('mes cerrado', () => {
    let negocio: Negocio;
    let token: string;

    beforeAll(async () => {
      ({ negocio, token } = await negocioConToken('Tienda C'));
    });

    it('una fecha de un mes CERRADO → 400', async () => {
      await cerrar(negocio.idNegocio, 2026, 2);
      const res = await documento(token, { fecha: '2026-02-10' }).expect(400);
      expect(res.body).toEqual(
        error400(
          'El mes 02/2026 está cerrado (el último mes cerrado es 02/2026). Registre la operación con una fecha de un mes abierto.',
        ),
      );
    });

    it('un mes sin periodo detrás del último cerrado también se rechaza y no se crea', async () => {
      await documento(token, { fecha: '2026-04-02' }).expect(201);
      await cerrar(negocio.idNegocio, 2026, 4);
      const res = await documento(token, { fecha: '2026-03-15' }).expect(400);
      expect(res.body.message).toMatch(
        /^El mes 03\/2026 está cerrado \(el último mes cerrado es 04\/2026\)/,
      );
      expect((await periodos(negocio.idNegocio)).map((p) => p.mes)).toEqual([
        2, 4,
      ]);
    });

    it('el mes siguiente al cerrado se acepta', async () => {
      await documento(token, { fecha: '2026-05-01' }).expect(201);
    });
  });

  describe('concurrencia y aislamiento', () => {
    it('10 documentos simultáneos de un mes nuevo crean un periodo y números 1..10', async () => {
      const { negocio, token } = await negocioConToken('Tienda D');
      const respuestas = await Promise.all(
        Array.from({ length: 10 }, () =>
          documento(token, { fecha: '2026-03-03' }),
        ),
      );
      expect(respuestas.map((r) => r.status)).toEqual(Array(10).fill(201));
      const numeros = respuestas
        .map((r) => r.body.numero as number)
        .sort((a, b) => a - b);
      expect(numeros).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      const marzo = (await periodos(negocio.idNegocio)).filter(
        (p) => p.mes === 3,
      );
      expect(marzo).toHaveLength(1);
      expect(new Set(respuestas.map((r) => r.body.idPeriodo))).toEqual(
        new Set([marzo[0].id_periodo]),
      );
    });

    it('los documentos de A no tocan el periodo ni el correlativo de B', async () => {
      const a = await negocioConToken('Tienda A2');
      const b = await negocioConToken('Tienda B2');
      await documento(a.token, { fecha: '2026-04-01' }).expect(201);
      expect(await ultimoNumero(b.negocio.idNegocio)).toBe(0);
      expect((await periodos(b.negocio.idNegocio)).map((p) => p.mes)).toEqual([
        2,
      ]);
      // El número de B arranca en 1 aunque A ya tenga documentos.
      const deB = await documento(b.token, { fecha: '2026-04-01' }).expect(201);
      expect(deB.body.numero).toBe(1);
    });
  });
});
