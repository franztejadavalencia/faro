import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { Usuario } from '../src/seguridad/entities/usuario.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import { crearUsuarioConPermisos } from './utils/roles-de-prueba';
import { codigoTotp, secretoDeUri } from './utils/totp-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

interface Evento {
  id: number;
  evento: string;
  idNegocio: number | null;
  usuario: { id: number; nombre: string } | null;
  detalle: Record<string, unknown> | null;
  [campo: string]: unknown;
}

/**
 * Admin de plataforma (D16, spec §4.1 y §4.2): negocios, clave y 2FA del dueño y bitácora de
 * plataforma, sin acceso a datos comerciales (spec §2). El admin enrola su 2FA por la API
 * (obligatoria) y repite el código en las dos acciones que piden reautenticar (A1).
 */
describe('Admin de plataforma (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  let secuencia = 0;
  let admin: UsuarioDePrueba;
  let tokenAdmin: string;
  let secretoAdmin: string;

  const http = () => request(app.getHttpServer());
  const en = (token: string) => ({ Authorization: `Bearer ${token}` });
  const login = (u: Pick<UsuarioDePrueba, 'usuario' | 'clave'>) =>
    http().post('/api/auth/login').send({ usuario: u.usuario, clave: u.clave });
  const tokenDe = async (u: UsuarioDePrueba): Promise<string> =>
    (await login(u).expect(200)).body.token as string;
  const fila = (idUsuario: number) =>
    dataSource.getRepository(Usuario).findOneOrFail({
      where: { idUsuario },
      select: {
        idUsuario: true,
        clave: true,
        totpSecreto: true,
        totpActivo: true,
        totpUltimoPaso: true,
        versionSesion: true,
        intentosFallidos: true,
        bloqueadoHasta: true,
        debeCambiarClave: true,
        usuarioModificacion: true,
      },
    });
  const eventosDe = (idNegocio: number) =>
    dataSource.query<
      {
        evento: string;
        id_usuario: number | null;
        detalle: Record<string, unknown> | null;
      }[]
    >(
      `SELECT evento, id_usuario, detalle FROM bitacora WHERE id_negocio = $1 AND evento <> 'LOGIN_OK' ORDER BY id_bitacora`,
      [idNegocio],
    );

  /** Un código TOTP **actual** del admin: el antirreúso exige un paso nuevo cada vez. */
  async function codigoAdmin(): Promise<string> {
    await dataSource.query(
      `UPDATE usuario SET totp_ultimo_paso = NULL WHERE id_usuario = $1`,
      [admin.idUsuario],
    );
    return codigoTotp(secretoAdmin);
  }

  /** Admin con la 2FA activa por la API: login → configurar → verificar. */
  async function nuevoAdmin() {
    const u = await crearUsuarioDePrueba(dataSource, { negocio: null });
    const { body } = await login(u).expect(200);
    const temporal = body.tokenTemporal as string;
    const configurado = await http()
      .post('/api/auth/2fa/configurar')
      .set(en(temporal))
      .expect(200);
    const secreto = secretoDeUri(configurado.body.uri as string);
    const sesion = await http()
      .post('/api/auth/2fa/verificar')
      .set(en(temporal))
      .send({ codigo: await codigoTotp(secreto) })
      .expect(200);
    return { u, secreto, token: sesion.body.token as string };
  }

  /** Un negocio con su dueño y un empleado, cada prueba con los suyos. */
  async function nuevoNegocio() {
    secuencia += 1;
    const negocio: Negocio = await crearNegocioDePrueba(
      dataSource,
      `Tienda ${secuencia} Ñandú`,
    );
    const dueno = await crearUsuarioDePrueba(dataSource, { negocio });
    const empleado = await crearUsuarioConPermisos(dataSource, negocio, [
      'productos.ver',
    ]);
    return { negocio, dueno, empleado, token: await tokenDe(dueno) };
  }

  /** Activa la 2FA del dueño por su propia API (decisión 97). */
  async function conDosFactores(dueno: UsuarioDePrueba, token: string) {
    const config = await http()
      .post('/api/cuenta/2fa/configurar')
      .set(en(token))
      .send({ clave: dueno.clave })
      .expect(200);
    const secreto = secretoDeUri(config.body.uri as string);
    const activada = await http()
      .post('/api/cuenta/2fa/activar')
      .set(en(token))
      .send({ codigo: await codigoTotp(secreto) })
      .expect(200);
    return { secreto, token: activada.body.token as string };
  }

  const suspender = (
    id: number,
    cuerpo: Record<string, unknown> = { motivo: 'Falta de pago' },
  ) =>
    http()
      .post(`/api/plataforma/negocios/${id}/suspender`)
      .set(en(tokenAdmin))
      .send(cuerpo);
  const activar = (id: number, cuerpo: Record<string, unknown> = {}) =>
    http()
      .post(`/api/plataforma/negocios/${id}/activar`)
      .set(en(tokenAdmin))
      .send(cuerpo);
  /**
   * Las dos acciones que piden el código del admin: el código se arma al enviar (un paso nuevo
   * cada vez), así que `.expect(estado)` se resuelve aquí y devuelve la respuesta.
   */
  const conCodigo =
    (
      ruta: (id: number) => string,
      porDefecto: (codigo: string) => Record<string, unknown>,
    ) =>
    (id: number, cuerpo?: Record<string, unknown>) => ({
      expect: async (estado: number) => {
        const respuesta = await http()
          .post(ruta(id))
          .set(en(tokenAdmin))
          .send(cuerpo ?? porDefecto(await codigoAdmin()));
        expect(respuesta.status).toBe(estado);
        return respuesta;
      },
    });
  const restablecerClave = conCodigo(
    (id) => `/api/plataforma/negocios/${id}/dueno/restablecer-clave`,
    (codigo) => ({ codigo }),
  );
  const restablecer2fa = conCodigo(
    (id) => `/api/plataforma/negocios/${id}/dueno/restablecer-2fa`,
    (codigo) => ({ codigo, motivo: 'Perdió el teléfono' }),
  );

  beforeAll(async () => {
    app = await crearApp();
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
    const a = await nuevoAdmin();
    admin = a.u;
    tokenAdmin = a.token;
    secretoAdmin = a.secreto;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('el admin no entra a rutas de negocio (y viceversa)', () => {
    const RUTAS_DE_NEGOCIO = [
      '/api/negocio',
      '/api/usuarios',
      '/api/roles',
      '/api/productos',
      '/api/lineas',
      '/api/proveedores',
      '/api/ajustes-inventario',
      '/api/ventas',
      '/api/compras',
      '/api/gastos',
      '/api/cierre',
      '/api/contabilidad/plan-cuentas',
      '/api/contabilidad/cuadre',
      '/api/bitacora',
      '/api/analisis/estado-resultados?mes=2026-01',
      '/api/analisis/ranking?mes=2026-01',
      '/api/analisis/dashboard',
    ];

    it.each(RUTAS_DE_NEGOCIO)(
      'GET %s → 403 con la sesión del admin',
      async (ruta) => {
        await http().get(ruta).set(en(tokenAdmin)).expect(403);
      },
    );

    it('un dueño y un empleado no entran a /api/plataforma', async () => {
      const { token, empleado } = await nuevoNegocio();
      for (const t of [token, await tokenDe(empleado)]) {
        await http().get('/api/plataforma/negocios').set(en(t)).expect(403);
        await http().get('/api/plataforma/bitacora').set(en(t)).expect(403);
        await http()
          .post('/api/plataforma/negocios/1/suspender')
          .set(en(t))
          .send({ motivo: 'x' })
          .expect(403);
      }
    });

    it('sin sesión → 401', async () => {
      await http().get('/api/plataforma/negocios').expect(401);
      await http().get('/api/plataforma/bitacora').expect(401);
    });
  });

  describe('lista de negocios', () => {
    it('trae solo datos de cuenta, sin contadores ni montos comerciales', async () => {
      const { negocio, dueno } = await nuevoNegocio();
      const { body } = await http()
        .get(`/api/plataforma/negocios?q=${encodeURIComponent(negocio.nombre)}`)
        .set(en(tokenAdmin))
        .expect(200);
      expect(body.total).toBe(1);
      const item = body.items[0];
      expect(item).toEqual({
        idNegocio: negocio.idNegocio,
        nombre: negocio.nombre,
        nit: null,
        estado: 'ACTIVO',
        fechaRegistro: expect.any(String),
        fechaInicio: negocio.fechaInicio,
        metodoValuacion: 'PPP',
        regimen: expect.objectContaining({ codigo: 'GENERAL' }),
        usuariosActivos: 2,
        dueno: {
          idUsuario: dueno.idUsuario,
          usuario: dueno.usuario,
          nombre: expect.any(String),
          activo: true,
          bloqueado: false,
          dosFactores: false,
        },
      });
      const texto = JSON.stringify(body);
      for (const palabra of [
        'venta',
        'compra',
        'producto',
        'monto',
        'costo',
        'clave"',
      ]) {
        expect(texto.toLowerCase()).not.toContain(palabra);
      }
    });

    it('filtra por estado y por NIT, pagina y trae uno por id; id inexistente → 404', async () => {
      const a = await nuevoNegocio();
      const b = await nuevoNegocio();
      await dataSource.query(
        `UPDATE negocio SET nit = '77ABC-1' WHERE id_negocio = $1`,
        [b.negocio.idNegocio],
      );
      await suspender(b.negocio.idNegocio).expect(200);

      const porNit = await http()
        .get('/api/plataforma/negocios?q=77abc')
        .set(en(tokenAdmin))
        .expect(200);
      expect(
        porNit.body.items.map((n: { idNegocio: number }) => n.idNegocio),
      ).toEqual([b.negocio.idNegocio]);
      const suspendidos = await http()
        .get('/api/plataforma/negocios?estado=SUSPENDIDO&tamano=1&pagina=1')
        .set(en(tokenAdmin))
        .expect(200);
      expect(suspendidos.body.items).toHaveLength(1);
      expect(suspendidos.body.items[0].estado).toBe('SUSPENDIDO');
      const uno = await http()
        .get(`/api/plataforma/negocios/${a.negocio.idNegocio}`)
        .set(en(tokenAdmin))
        .expect(200);
      expect(uno.body.idNegocio).toBe(a.negocio.idNegocio);
      await http()
        .get('/api/plataforma/negocios/999999')
        .set(en(tokenAdmin))
        .expect(404);
      await http()
        .get('/api/plataforma/negocios?estado=OTRO')
        .set(en(tokenAdmin))
        .expect(400);
      await http()
        .get('/api/plataforma/negocios?q=%25')
        .set(en(tokenAdmin))
        .expect(200)
        .then((r) => expect(r.body.total).toBe(0));
    });
  });

  describe('suspender y activar', () => {
    it('un negocio suspendido no entra: login genérico 401, token abierto 401; al activar vuelven', async () => {
      const { negocio, dueno, empleado, token } = await nuevoNegocio();
      const tokenEmpleado = await tokenDe(empleado);
      await http().get('/api/negocio').set(en(token)).expect(200);

      const { body } = await suspender(negocio.idNegocio, {
        motivo: 'Falta de pago',
      }).expect(200);
      expect(body.estado).toBe('SUSPENDIDO');

      await http().get('/api/negocio').set(en(token)).expect(401);
      await http().get('/api/productos').set(en(tokenEmpleado)).expect(401);
      for (const u of [dueno, empleado]) {
        const r = await login(u).expect(401);
        expect(r.body.message).toBe('Credenciales inválidas');
      }
      await suspender(negocio.idNegocio).expect(409);

      expect(
        (await activar(negocio.idNegocio, { motivo: 'Pagó' }).expect(200)).body
          .estado,
      ).toBe('ACTIVO');
      await login(dueno).expect(200);
      await login(empleado).expect(200);
      await activar(negocio.idNegocio).expect(409);
    });

    it('el motivo es obligatorio al suspender y opcional al activar; el negocio no existe → 404', async () => {
      const { negocio } = await nuevoNegocio();
      await suspender(negocio.idNegocio, {}).expect(400);
      await suspender(negocio.idNegocio, { motivo: '   ' }).expect(400);
      await suspender(negocio.idNegocio, { motivo: 'x'.repeat(301) }).expect(
        400,
      );
      await suspender(negocio.idNegocio, { motivo: 'a', idNegocio: 5 }).expect(
        400,
      );
      expect(
        (
          await dataSource
            .getRepository(Negocio)
            .findOneByOrFail({ idNegocio: negocio.idNegocio })
        ).estado,
      ).toBe('ACTIVO');
      await suspender(999999).expect(404);
      await activar(999999).expect(404);
    });

    it('queda en la bitácora DEL NEGOCIO, con el admin como autor, visible al dueño', async () => {
      const { negocio, token } = await nuevoNegocio();
      await suspender(negocio.idNegocio, { motivo: 'Fraude' }).expect(200);
      await activar(negocio.idNegocio).expect(200);

      const filas = await eventosDe(negocio.idNegocio);
      expect(filas).toEqual([
        {
          evento: 'NEGOCIO_SUSPENDIDO',
          id_usuario: admin.idUsuario,
          detalle: { actor: 'PLATAFORMA', motivo: 'Fraude' },
        },
        {
          evento: 'NEGOCIO_ACTIVADO',
          id_usuario: admin.idUsuario,
          detalle: { actor: 'PLATAFORMA' },
        },
      ]);
      const visto = await http()
        .get('/api/bitacora?evento=NEGOCIO_SUSPENDIDO')
        .set(en(token))
        .expect(200);
      expect(visto.body.items).toHaveLength(1);
      expect(visto.body.items[0].usuario.id).toBe(admin.idUsuario);
    });
  });

  describe('restablecer la clave del dueño', () => {
    it('la clave es del sistema, se entrega una vez, con no-store; el dueño debe cambiarla y sus sesiones mueren', async () => {
      const { negocio, dueno, token } = await nuevoNegocio();
      await dataSource.query(
        `UPDATE usuario SET intentos_fallidos = 2, bloqueado_hasta = now() + interval '1 hour' WHERE id_usuario = $1`,
        [dueno.idUsuario],
      );
      const antes = await fila(dueno.idUsuario);

      const r = await restablecerClave(negocio.idNegocio, {
        codigo: await codigoAdmin(),
        motivo: 'La olvidó',
      }).expect(200);
      expect(r.headers['cache-control']).toBe('no-store');
      const temporal = r.body.claveTemporal as string;
      expect(temporal).toMatch(/^[0-9a-f]{12}$/);

      await http().get('/api/negocio').set(en(token)).expect(401);
      const entrada = await login({
        usuario: dueno.usuario,
        clave: temporal,
      }).expect(200);
      expect(entrada.body.usuario.debeCambiarClave).toBe(true);
      const despues = await fila(dueno.idUsuario);
      await login(dueno).expect(401);
      expect(despues.versionSesion).toBe(antes.versionSesion + 1);
      expect(despues.intentosFallidos).toBe(0);
      expect(despues.bloqueadoHasta).toBeNull();
      expect(despues.usuarioModificacion).toBe(admin.idUsuario);

      const evento = (await eventosDe(negocio.idNegocio)).find(
        (e) => e.evento === 'CLAVE_RESTABLECIDA',
      );
      expect(evento).toEqual({
        evento: 'CLAVE_RESTABLECIDA',
        id_usuario: admin.idUsuario,
        detalle: {
          idUsuarioObjetivo: dueno.idUsuario,
          actor: 'PLATAFORMA',
          motivo: 'La olvidó',
        },
      });
    });

    it('la clave temporal no está en ninguna fila de la bitácora ni de la actividad', async () => {
      const { negocio } = await nuevoNegocio();
      const { body } = await restablecerClave(negocio.idNegocio).expect(200);
      const temporal = body.claveTemporal as string;
      const bitacora = await dataSource.query<{ t: string }[]>(
        `SELECT to_jsonb(b)::text AS t FROM bitacora b`,
      );
      const actividad = await dataSource.query<{ t: string }[]>(
        `SELECT to_jsonb(a)::text AS t FROM bitacora_actividad a`,
      );
      expect(bitacora.length).toBeGreaterThan(0);
      expect(actividad.length).toBeGreaterThan(0);
      for (const { t } of [...bitacora, ...actividad]) {
        expect(t).not.toContain(temporal);
      }
    });

    it('A1: un código del admin malo → 400, suma al bloqueo del admin y el dueño no cambia', async () => {
      const otro = await nuevoAdmin();
      const { negocio, dueno } = await nuevoNegocio();
      const antes = await fila(dueno.idUsuario);

      const r = await http()
        .post(
          `/api/plataforma/negocios/${negocio.idNegocio}/dueno/restablecer-clave`,
        )
        .set(en(otro.token))
        .send({ codigo: '000000' })
        .expect(400);
      expect(r.body.claveTemporal).toBeUndefined();
      await http()
        .post(
          `/api/plataforma/negocios/${negocio.idNegocio}/dueno/restablecer-clave`,
        )
        .set(en(otro.token))
        .send({})
        .expect(400);

      const despues = await fila(dueno.idUsuario);
      expect(despues.clave).toBe(antes.clave);
      expect(despues.versionSesion).toBe(antes.versionSesion);
      expect((await fila(otro.u.idUsuario)).intentosFallidos).toBe(1);
      const fallos = await dataSource.query<
        { detalle: Record<string, unknown> }[]
      >(
        `SELECT detalle FROM bitacora WHERE id_usuario = $1 AND evento = 'VERIFICACION_2FA_FALLIDA'`,
        [otro.u.idUsuario],
      );
      expect(fallos).toHaveLength(1);
      expect(fallos[0].detalle.contexto).toBe('REAUTENTICACION_ADMIN');
      await login(dueno).expect(200);
    });

    it('un negocio inexistente → 404 sin gastar el código del admin', async () => {
      await restablecerClave(999999).expect(404);
      await http()
        .post('/api/plataforma/negocios/999999/dueno/desbloquear')
        .set(en(tokenAdmin))
        .send({})
        .expect(404);
    });
  });

  describe('desbloquear al dueño', () => {
    it('quita el bloqueo sin cortar sus sesiones y lo deja en la bitácora del negocio', async () => {
      const { negocio, dueno, token } = await nuevoNegocio();
      await dataSource.query(
        `UPDATE usuario SET intentos_fallidos = 0, bloqueado_hasta = now() + interval '1 hour' WHERE id_usuario = $1`,
        [dueno.idUsuario],
      );
      const antes = await fila(dueno.idUsuario);

      const r = await http()
        .post(`/api/plataforma/negocios/${negocio.idNegocio}/dueno/desbloquear`)
        .set(en(tokenAdmin))
        .send({ motivo: 'Se equivocó' })
        .expect(200);
      expect(r.body).toEqual(
        expect.objectContaining({
          idUsuario: dueno.idUsuario,
          bloqueado: false,
        }),
      );

      const despues = await fila(dueno.idUsuario);
      expect(despues.bloqueadoHasta).toBeNull();
      expect(despues.versionSesion).toBe(antes.versionSesion);
      await http().get('/api/negocio').set(en(token)).expect(200);
      expect((await eventosDe(negocio.idNegocio)).map((e) => e.evento)).toEqual(
        ['USUARIO_DESBLOQUEADO'],
      );
    });
  });

  describe('restablecer la 2FA del dueño (decisión 97)', () => {
    it('entra con OK, sus sesiones previas dan 401 y no quedan secreto ni códigos', async () => {
      const { negocio, dueno, token } = await nuevoNegocio();
      const activa = await conDosFactores(dueno, token);
      expect((await login(dueno).expect(200)).body.estado).toBe(
        'VERIFICAR_2FA',
      );
      const antes = await fila(dueno.idUsuario);
      expect(antes.totpActivo).toBe(true);

      const r = await restablecer2fa(negocio.idNegocio, {
        codigo: await codigoAdmin(),
        motivo: 'Perdió el teléfono',
      }).expect(200);
      expect(r.body.dosFactores).toBe(false);

      await http().get('/api/negocio').set(en(activa.token)).expect(401);
      const entrada = await login(dueno).expect(200);
      expect(entrada.body.estado).toBe('OK');
      expect(entrada.body.token).toEqual(expect.any(String));
      await http().get('/api/negocio').set(en(entrada.body.token)).expect(200);

      const despues = await fila(dueno.idUsuario);
      expect(despues.totpActivo).toBe(false);
      expect(despues.totpSecreto).toBeNull();
      expect(despues.totpUltimoPaso).toBeNull();
      expect(despues.versionSesion).toBe(antes.versionSesion + 1);
      expect(despues.usuarioModificacion).toBe(admin.idUsuario);
      const codigos = await dataSource.query<unknown[]>(
        `SELECT 1 FROM usuario_codigo_respaldo WHERE id_usuario = $1`,
        [dueno.idUsuario],
      );
      expect(codigos).toHaveLength(0);

      const evento = (await eventosDe(negocio.idNegocio)).find(
        (e) => e.evento === 'RESTABLECIMIENTO_2FA',
      );
      expect(evento).toEqual({
        evento: 'RESTABLECIMIENTO_2FA',
        id_usuario: admin.idUsuario,
        detalle: {
          idUsuarioObjetivo: dueno.idUsuario,
          actor: 'PLATAFORMA',
          motivo: 'Perdió el teléfono',
        },
      });
      expect(JSON.stringify(evento)).not.toContain(activa.secreto);
    });

    it('sin 2FA activa → 409; sin motivo → 400; con un código malo → 400 y la 2FA sigue', async () => {
      const sin = await nuevoNegocio();
      await restablecer2fa(sin.negocio.idNegocio).expect(409);

      const con = await nuevoNegocio();
      await conDosFactores(con.dueno, con.token);
      await restablecer2fa(con.negocio.idNegocio, {
        codigo: await codigoAdmin(),
      }).expect(400);
      const otro = await nuevoAdmin();
      await http()
        .post(
          `/api/plataforma/negocios/${con.negocio.idNegocio}/dueno/restablecer-2fa`,
        )
        .set(en(otro.token))
        .send({ codigo: '000000', motivo: 'x' })
        .expect(400);
      expect((await fila(con.dueno.idUsuario)).totpActivo).toBe(true);
    });
  });

  describe('bitácora de plataforma', () => {
    it('no expone datos comerciales: solo lo que pasa sin negocio y las acciones del admin', async () => {
      const { negocio, dueno } = await nuevoNegocio();
      await login({ usuario: 'nadie_existe', clave: 'clave-que-no-es' }).expect(
        401,
      );
      await dataSource.query(
        `INSERT INTO bitacora (id_negocio, id_usuario, evento, detalle, user_agent) VALUES
           ($1, $2, 'CIERRE_MES', '{"mes":"2026-01","gastoTotal":"1500.00"}', 'Mozilla'),
           ($1, $2, 'ANULACION_DOCUMENTO', '{"documento":"VENTA","id":1,"numero":7}', 'Mozilla'),
           ($1, $2, 'CAMBIO_REGIMEN', '{"anterior":"GENERAL","nuevo":"SIMPLIFICADO"}', 'Mozilla'),
           ($1, $3, 'CIERRE_MES', '{"mes":"2026-02"}', 'Mozilla'),
           ($1, $2, 'NEGOCIO_SUSPENDIDO', '{"actor":"PLATAFORMA","motivo":"falsificado por el dueño"}', 'Mozilla'),
           (NULL, NULL, 'REGISTRO_RECHAZADO', '{"motivo":"CORREO_EXISTENTE"}', 'Mozilla')`,
        [negocio.idNegocio, dueno.idUsuario, admin.idUsuario],
      );
      await suspender(negocio.idNegocio, { motivo: 'Revisión' }).expect(200);
      await activar(negocio.idNegocio).expect(200);
      await restablecerClave(negocio.idNegocio).expect(200);

      const { body } = await http()
        .get('/api/plataforma/bitacora?tamano=100')
        .set(en(tokenAdmin))
        .expect(200);
      const items = body.items as Evento[];
      const eventos = items.map((i) => i.evento);

      for (const comercial of [
        'CIERRE_MES',
        'ANULACION_DOCUMENTO',
        'CAMBIO_REGIMEN',
        'REAPERTURA_MES',
      ]) {
        expect(eventos).not.toContain(comercial);
      }
      expect(eventos).toEqual(
        expect.arrayContaining([
          'LOGIN_FALLIDO',
          'REGISTRO_RECHAZADO',
          'NEGOCIO_SUSPENDIDO',
          'NEGOCIO_ACTIVADO',
          'CLAVE_RESTABLECIDA',
        ]),
      );
      // El «NEGOCIO_SUSPENDIDO» firmado por el dueño no entra: se filtra por autor de plataforma.
      const suspendidos = items.filter(
        (i) =>
          i.evento === 'NEGOCIO_SUSPENDIDO' &&
          i.idNegocio === negocio.idNegocio,
      );
      expect(suspendidos.map((i) => i.usuario?.id)).toEqual([admin.idUsuario]);
      // V12: el nombre del negocio afectado (dato de cuenta); `null` en lo que pasa sin negocio.
      const [{ nombre }] = await dataSource.query<{ nombre: string }[]>(
        `SELECT nombre FROM negocio WHERE id_negocio = $1`,
        [negocio.idNegocio],
      );
      expect(suspendidos[0].negocio).toBe(nombre);
      for (const item of items) {
        if (item.idNegocio === null) expect(item.negocio).toBeNull();
      }
      expect(JSON.stringify(body)).not.toMatch(
        /gastoTotal|1500|falsificado|numero/,
      );
      for (const item of items) {
        expect(item).not.toHaveProperty('userAgent');
        expect(item).not.toHaveProperty('user_agent');
        expect(JSON.stringify(item)).not.toContain('Mozilla');
        if (item.idNegocio !== null)
          expect(item.usuario?.id).toBe(admin.idUsuario);
      }
    });

    it('filtra por evento, por negocio y por fechas; valida el filtro', async () => {
      const { negocio } = await nuevoNegocio();
      await suspender(negocio.idNegocio).expect(200);
      const por = async (q: string) =>
        (
          await http()
            .get(`/api/plataforma/bitacora?${q}`)
            .set(en(tokenAdmin))
            .expect(200)
        ).body.items as Evento[];

      const unNegocio = await por(`idNegocio=${negocio.idNegocio}`);
      expect(unNegocio.map((i) => i.evento)).toEqual(['NEGOCIO_SUSPENDIDO']);
      expect(
        (await por('evento=LOGIN_FALLIDO')).every(
          (i) => i.evento === 'LOGIN_FALLIDO',
        ),
      ).toBe(true);
      expect(await por('desde=2000-01-01&hasta=2000-01-02')).toEqual([]);
      await http()
        .get('/api/plataforma/bitacora?evento=INVENTADO')
        .set(en(tokenAdmin))
        .expect(400);
      await http()
        .get('/api/plataforma/bitacora?desde=2026-02-01&hasta=2026-01-01')
        .set(en(tokenAdmin))
        .expect(400);
      await http()
        .get('/api/plataforma/bitacora?tamano=101')
        .set(en(tokenAdmin))
        .expect(400);
    });

    it('aislamiento: un negocio no ve las acciones del admin sobre otro', async () => {
      const a = await nuevoNegocio();
      const b = await nuevoNegocio();
      await suspender(b.negocio.idNegocio, { motivo: 'Solo B' }).expect(200);
      const deA = await http()
        .get('/api/bitacora?tamano=100')
        .set(en(a.token))
        .expect(200);
      expect((deA.body.items as Evento[]).map((i) => i.evento)).not.toContain(
        'NEGOCIO_SUSPENDIDO',
      );
      expect(JSON.stringify(deA.body)).not.toContain('Solo B');
    });
  });
});
