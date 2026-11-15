import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { BitacoraActividad } from '../src/common/actividad/bitacora-actividad.entity';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/configurar-app';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { crearApp } from './utils/crear-app';
import { errorApi, UUID_V4 } from './utils/error-api';
import { limpiarBase } from './utils/limpiar-base';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

interface FilaActividad {
  id_negocio: number | null;
  id_usuario: number | null;
  metodo: string;
  ruta: string;
  modulo: string | null;
  opcion: string | null;
  estado_http: number;
  id_solicitud: string;
}

interface ItemActividad {
  id: number;
  usuario: { id: number; nombre: string } | null;
  metodo: string;
  ruta: string;
  modulo: string | null;
  opcion: string | null;
  estadoHttp: number;
  idSolicitud: string;
}

/**
 * B9 (decisiones 114 y 115): Nº de solicitud en la cabecera y en todo error,
 * bitácora de actividad (escrituras exitosas y errores ≥ 400) y su consulta por
 * negocio. El `insert` de la actividad no se espera: las filas se buscan
 * sondeando la base.
 */
describe('Nº de solicitud y bitácora de actividad (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  let negocioA: Negocio;
  let negocioB: Negocio;
  let duenoA: UsuarioDePrueba;
  let empleadoA: UsuarioDePrueba;
  let duenoB: UsuarioDePrueba;
  let tokenDuenoA: string;
  let tokenEmpleadoA: string;
  let tokenDuenoB: string;

  const http = () => request(app.getHttpServer());
  const en = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tokenDe = async (u: UsuarioDePrueba): Promise<string> =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;

  /** Filas de actividad de un Nº, esperando hasta ~2 s a que llegue el insert. */
  async function actividadDe(
    idSolicitud: string,
    esperadas = 1,
  ): Promise<FilaActividad[]> {
    for (let intento = 0; intento < 40; intento++) {
      const filas = await dataSource.query<FilaActividad[]>(
        'SELECT * FROM bitacora_actividad WHERE id_solicitud = $1',
        [idSolicitud],
      );
      if (filas.length >= esperadas) return filas;
      await new Promise((r) => setTimeout(r, 50));
    }
    return [];
  }

  /** Para comprobar que algo **no** se registró: espera lo mismo que una que sí. */
  async function sinActividad(idSolicitud: string): Promise<void> {
    await new Promise((r) => setTimeout(r, 300));
    const filas = await dataSource.query<FilaActividad[]>(
      'SELECT * FROM bitacora_actividad WHERE id_solicitud = $1',
      [idSolicitud],
    );
    expect(filas).toEqual([]);
  }

  beforeAll(async () => {
    app = await crearApp();
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
    negocioA = await crearNegocioDePrueba(dataSource, 'Tienda A');
    negocioB = await crearNegocioDePrueba(dataSource, 'Tienda B');
    duenoA = await crearUsuarioDePrueba(dataSource, {
      negocio: negocioA,
      nombre: 'Ana',
    });
    empleadoA = await crearUsuarioDePrueba(dataSource, {
      negocio: negocioA,
      rol: 'EMPLEADO',
    });
    duenoB = await crearUsuarioDePrueba(dataSource, { negocio: negocioB });
    tokenDuenoA = await tokenDe(duenoA);
    tokenEmpleadoA = await tokenDe(empleadoA);
    tokenDuenoB = await tokenDe(duenoB);
  });

  afterAll(async () => {
    // Deja terminar los insert sin esperar antes de cerrar la conexión.
    await new Promise((r) => setTimeout(r, 200));
    await app.close();
  });

  describe('Nº de solicitud', () => {
    it('va en la cabecera de una respuesta exitosa', async () => {
      const res = await http().get('/api/salud').expect(200);
      expect(res.headers['x-request-id']).toMatch(UUID_V4);
    });

    it('en un error, el cuerpo trae el mismo Nº que la cabecera', async () => {
      const res = await http().get('/api/no-existe').expect(404);
      expect(res.body).toEqual(
        errorApi(
          {
            statusCode: 404,
            message: 'Cannot GET /api/no-existe',
            error: 'Not Found',
          },
          { metodo: 'GET', ruta: '/api/no-existe' },
        ),
      );
      expect(res.body.idSolicitud).toBe(res.headers['x-request-id']);
    });

    it('ignora un X-Request-Id enviado por el cliente', async () => {
      const res = await http()
        .get('/api/no-existe')
        .set('X-Request-Id', 'elegido-por-el-cliente')
        .expect(404);
      expect(res.headers['x-request-id']).not.toBe('elegido-por-el-cliente');
      expect(res.body.idSolicitud).toMatch(UUID_V4);
    });

    it('cada pedido tiene su Nº', async () => {
      const [a, b] = await Promise.all([
        http().get('/api/salud'),
        http().get('/api/salud'),
      ]);
      expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
    });

    it('CORS expone la cabecera al frontend', async () => {
      const res = await http()
        .get('/api/salud')
        .set('Origin', 'http://localhost:4200');
      expect(res.headers['access-control-expose-headers']).toMatch(
        /X-Request-Id/i,
      );
    });

    it('un 400 del ValidationPipe conserva message como arreglo y no trae la consulta', async () => {
      const res = await http()
        .get('/api/bitacora/actividad?pagina=0&clave=secreta')
        .set(en(tokenDuenoA))
        .expect(400);
      expect(Array.isArray(res.body.message)).toBe(true);
      expect(res.body.ruta).toBe('/api/bitacora/actividad');
      expect(JSON.stringify(res.body)).not.toContain('secreta');
    });
  });

  describe('bitácora de actividad', () => {
    it('un 403 queda con usuario, negocio, módulo y opción', async () => {
      const res = await http()
        .get('/api/bitacora/actividad')
        .set(en(tokenEmpleadoA))
        .expect(403);
      const [fila] = await actividadDe(res.body.idSolicitud);
      expect(fila).toMatchObject({
        id_negocio: negocioA.idNegocio,
        id_usuario: empleadoA.idUsuario,
        metodo: 'GET',
        ruta: '/api/bitacora/actividad',
        modulo: 'bitacora',
        opcion: 'ver',
        estado_http: 403,
      });
    });

    it('un 404 de ruta inexistente queda sin usuario ni negocio', async () => {
      const res = await http().post('/api/no-existe').expect(404);
      const [fila] = await actividadDe(res.body.idSolicitud);
      expect(fila).toMatchObject({
        id_negocio: null,
        id_usuario: null,
        metodo: 'POST',
        estado_http: 404,
      });
    });

    it('un 401 sin token también queda', async () => {
      const res = await http().get('/api/bitacora').expect(401);
      const [fila] = await actividadDe(res.body.idSolicitud);
      expect(fila).toMatchObject({ id_usuario: null, estado_http: 401 });
    });

    it('una escritura exitosa queda con su estado real; su evento lleva el mismo Nº', async () => {
      const res = await http()
        .post(`/api/usuarios/${empleadoA.idUsuario}/desbloquear`)
        .set(en(tokenDuenoA))
        .expect(204);
      const id = res.headers['x-request-id'] as string;
      const [fila] = await actividadDe(id);
      expect(fila).toMatchObject({
        id_negocio: negocioA.idNegocio,
        id_usuario: duenoA.idUsuario,
        metodo: 'POST',
        ruta: `/api/usuarios/${empleadoA.idUsuario}/desbloquear`,
        modulo: 'usuarios',
        opcion: 'editar',
        estado_http: 204,
      });
      const eventos = await dataSource.query<{ evento: string }[]>(
        'SELECT evento FROM bitacora WHERE id_solicitud = $1',
        [id],
      );
      expect(eventos).toEqual([{ evento: 'USUARIO_DESBLOQUEADO' }]);
    });

    it('un login exitoso queda sin usuario; su evento dice quién fue', async () => {
      const res = await http()
        .post('/api/auth/login')
        .send({ usuario: duenoB.usuario, clave: duenoB.clave })
        .expect(200);
      const id = res.headers['x-request-id'] as string;
      const [fila] = await actividadDe(id);
      expect(fila).toMatchObject({ id_usuario: null, estado_http: 200 });
      const [evento] = await dataSource.query<{ id_usuario: number }[]>(
        'SELECT id_usuario FROM bitacora WHERE id_solicitud = $1',
        [id],
      );
      expect(evento.id_usuario).toBe(duenoB.idUsuario);
    });

    it('un GET exitoso no se registra', async () => {
      const res = await http()
        .get('/api/bitacora')
        .set(en(tokenDuenoA))
        .expect(200);
      await sinActividad(res.headers['x-request-id'] as string);
    });

    it('es de solo inserción', async () => {
      await expect(
        dataSource.query('UPDATE bitacora_actividad SET estado_http = 200'),
      ).rejects.toThrow(/solo inserción/);
      await expect(
        dataSource.query('DELETE FROM bitacora_actividad'),
      ).rejects.toThrow(/solo inserción/);
    });
  });

  describe('GET /api/bitacora/actividad', () => {
    const consultar = (token: string, query = '') =>
      http().get(`/api/bitacora/actividad${query}`).set(en(token));

    it('el dueño A ve su actividad y no la de B; B tampoco la de A', async () => {
      const deB = await http()
        .post('/api/no-existe-b')
        .set(en(tokenDuenoB))
        .expect(404);
      await actividadDe(deB.body.idSolicitud);
      const desbloqueo = await http()
        .post(`/api/usuarios/${empleadoA.idUsuario}/desbloquear`)
        .set(en(tokenDuenoA))
        .expect(204);
      await actividadDe(desbloqueo.headers['x-request-id'] as string);

      const a = (await consultar(tokenDuenoA, '?tamano=100').expect(200))
        .body as { items: ItemActividad[] };
      expect(a.items.length).toBeGreaterThan(0);
      const idsA = await dataSource.query<{ id: number }[]>(
        'SELECT id_bitacora_actividad AS id FROM bitacora_actividad WHERE id_negocio = $1',
        [negocioA.idNegocio],
      );
      expect(a.items.map((i) => i.id).sort()).toEqual(
        idsA.map((f) => f.id).sort(),
      );
      expect(
        a.items.find((i) => i.idSolicitud === deB.body.idSolicitud),
      ).toBeUndefined();

      const b = (await consultar(tokenDuenoB, '?tamano=100').expect(200))
        .body as { items: ItemActividad[] };
      expect(
        b.items.find(
          (i) => i.idSolicitud === desbloqueo.headers['x-request-id'],
        ),
      ).toBeUndefined();
    });

    it('filtra por los 8 primeros caracteres del Nº y trae el usuario', async () => {
      const res = await http()
        .post(`/api/usuarios/${empleadoA.idUsuario}/desbloquear`)
        .set(en(tokenDuenoA))
        .expect(204);
      const id = res.headers['x-request-id'] as string;
      await actividadDe(id);
      const { body } = await consultar(
        tokenDuenoA,
        `?idSolicitud=${id.slice(0, 8).toUpperCase()}`,
      ).expect(200);
      expect(body.items).toEqual([
        expect.objectContaining({
          idSolicitud: id,
          usuario: { id: duenoA.idUsuario, nombre: 'Ana Prueba' },
          modulo: 'usuarios',
          estadoHttp: 204,
        }),
      ]);
    });

    it('un Nº con comodines o muy corto es 400', async () => {
      await consultar(
        tokenDuenoA,
        '?idSolicitud=%25%25%25%25%25%25%25%25',
      ).expect(400);
      await consultar(tokenDuenoA, '?idSolicitud=abc').expect(400);
    });
  });
});

describe('Bitácora de actividad que falla al escribir (e2e)', () => {
  it('la respuesta no cambia y el fallo va al log', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getRepositoryToken(BitacoraActividad))
      .useValue({
        insert: () => Promise.reject(new Error('base de la bitácora caída')),
      })
      .compile();
    const app = modulo.createNestApplication<NestExpressApplication>();
    configurarApp(app);
    await app.init();
    try {
      const res = await request(app.getHttpServer())
        .post('/api/no-existe')
        .expect(404);
      expect(res.body.message).toBe('Cannot POST /api/no-existe');
      await new Promise((r) => setTimeout(r, 100));
      expect(log).toHaveBeenCalledWith(
        expect.stringContaining('base de la bitácora caída'),
      );
    } finally {
      log.mockRestore();
      await app.close();
    }
  });
});
