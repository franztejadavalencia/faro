import { randomBytes } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource, IsNull, Not } from 'typeorm';
import { fechaDe } from '../src/common/utils/date.utils';
import { Cuenta } from '../src/contabilidad/entities/cuenta.entity';
import * as planInicial from '../src/contabilidad/utils/plan-inicial';
import { CategoriaGasto } from '../src/gastos/entities/categoria-gasto.entity';
import { Correlativo } from '../src/plataforma/entities/correlativo.entity';
import { NegocioRegimen } from '../src/plataforma/entities/negocio-regimen.entity';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { Periodo } from '../src/plataforma/entities/periodo.entity';
import { Sucursal } from '../src/plataforma/entities/sucursal.entity';
import { MENSAJE_REGISTRO_RECHAZADO } from '../src/plataforma/services/registro.service';
import { primerDiaDelMes } from '../src/plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '../src/seguridad/constants/eventos-bitacora';
import { Bitacora } from '../src/seguridad/entities/bitacora.entity';
import { Persona } from '../src/seguridad/entities/persona.entity';
import { Usuario } from '../src/seguridad/entities/usuario.entity';
import { ROL_DUENO } from '../src/seguridad/permiso/constants/catalogo';
import { RolUsuario } from '../src/seguridad/permiso/entities/rol-usuario.entity';
import { errorApi } from './utils/error-api';
import { limpiarBase } from './utils/limpiar-base';

/** `POST /api/registro` (D2): todo o nada, sin revelar correos, con el dueño listo para entrar. */
describe('Registro (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  // Hora real: el registro valida `fecha_inicio` contra hoy.
  const esteMes = primerDiaDelMes(fechaDe(new Date()));
  const limiteAnterior = process.env.REGISTRO_LIMITE;

  const http = () => request(app.getHttpServer());
  const cuerpo = (correo: string, extra: { fechaInicio?: string } = {}) => ({
    negocio: {
      nombre: `Tienda ${correo}`,
      nit: '1234567',
      metodoValuacion: 'PEPS',
      regimen: 'SIMPLIFICADO',
      fechaInicio: extra.fechaInicio ?? esteMes,
    },
    dueno: {
      nombre: 'Ana',
      paterno: 'Pérez',
      correo,
      clave: randomBytes(12).toString('hex'),
    },
  });

  beforeAll(async () => {
    // Varios registros seguidos desde la misma IP: el límite real lo prueba su propio e2e.
    process.env.REGISTRO_LIMITE = '10000';
    // `ConfigModule.forRoot` valida el entorno al cargar `AppModule`: la app se importa después.
    const { crearApp } = await import('./utils/crear-app');
    app = await crearApp();
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    await limpiarBase(dataSource);
  });

  afterAll(async () => {
    await app.close();
    if (limiteAnterior === undefined) delete process.env.REGISTRO_LIMITE;
    else process.env.REGISTRO_LIMITE = limiteAnterior;
  });

  it('crea negocio, sucursal, régimen, plan, categorías, roles, persona, usuario, correlativos y primer periodo', async () => {
    const pedido = cuerpo('ana@correo.com');
    const res = await http().post('/api/registro').send(pedido).expect(201);
    expect(res.body).toEqual({
      idNegocio: expect.any(Number),
      usuario: 'ana@correo.com',
    });
    // Sin sesión: ni token ni menú en la respuesta.
    expect(Object.keys(res.body).sort()).toEqual(['idNegocio', 'usuario']);
    const idNegocio = res.body.idNegocio as number;

    const negocio = await dataSource.getRepository(Negocio).findOneByOrFail({
      idNegocio,
    });
    expect(negocio).toMatchObject({
      nombre: 'Tienda ana@correo.com',
      nit: '1234567',
      metodoValuacion: 'PEPS',
      criterioProrrateo: 'PORCENTAJE_VENTAS',
      fechaInicio: esteMes,
    });

    const sucursales = await dataSource
      .getRepository(Sucursal)
      .findBy({ idNegocio });
    expect(sucursales).toHaveLength(1);
    expect(sucursales[0].esPrincipal).toBe(true);

    const regimenes = await dataSource.getRepository(NegocioRegimen).find({
      where: { idNegocio },
      relations: { regimen: true },
    });
    expect(regimenes).toHaveLength(1);
    expect(regimenes[0].regimen!.codigo).toBe('SIMPLIFICADO');
    expect(regimenes[0].fechaDesde).toBe(esteMes);

    const cuentas = await dataSource.getRepository(Cuenta).find({
      where: { idNegocio },
      order: { codigo: 'ASC' },
    });
    // Las 13 del plan semilla más las 5 subcuentas de las categorías.
    expect(cuentas).toHaveLength(18);
    expect(cuentas.map((c) => c.codigo)).toEqual(
      expect.arrayContaining([
        '1.1.1.01',
        '1.1.4.01',
        '5.2.1',
        '5.2.1.01',
        '5.2.1.05',
        '5.2.2.01',
      ]),
    );

    const categorias = await dataSource.getRepository(CategoriaGasto).find({
      where: { idNegocio },
      relations: { cuenta: true },
      order: { idCategoriaGasto: 'ASC' },
    });
    expect(categorias.map((c) => [c.nombre, c.cuenta!.codigo])).toEqual([
      ['Alquileres', '5.2.1.01'],
      ['Sueldos', '5.2.1.02'],
      ['Servicios básicos', '5.2.1.03'],
      ['Impuesto régimen simplificado', '5.2.1.04'],
      ['Otros', '5.2.1.05'],
    ]);

    const roles = await dataSource.getRepository(RolUsuario).findBy({
      idNegocio,
    });
    expect(roles.map((r) => r.nombre).sort()).toEqual(['Dueño', 'Empleado']);

    const usuario = await dataSource.getRepository(Usuario).findOneByOrFail({
      usuario: 'ana@correo.com',
    });
    expect(usuario).toMatchObject({ idNegocio, debeCambiarClave: false });
    const persona = await dataSource.getRepository(Persona).findOneByOrFail({
      idPersona: usuario.idPersona,
    });
    expect(persona).toMatchObject({
      idNegocio,
      nombre: 'Ana',
      paterno: 'Pérez',
      correo: 'ana@correo.com',
    });
    const rolDueno = roles.find((r) => r.nombre === ROL_DUENO)!;
    expect(usuario.idRolUsuario).toBe(rolDueno.idRolUsuario);

    const correlativos = await dataSource
      .getRepository(Correlativo)
      .findBy({ idNegocio });
    expect(correlativos).toHaveLength(5);
    expect(correlativos.every((c) => c.ultimoNumero === 0)).toBe(true);

    const periodos = await dataSource.getRepository(Periodo).findBy({
      idNegocio,
    });
    expect(periodos).toHaveLength(1);
    expect(periodos[0]).toMatchObject({
      anio: Number(esteMes.slice(0, 4)),
      mes: Number(esteMes.slice(5, 7)),
      estado: 'ABIERTO',
    });

    const eventos = await dataSource.getRepository(Bitacora).find({
      where: { evento: EVENTOS_BITACORA.NEGOCIO_REGISTRADO },
    });
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      idNegocio,
      idUsuario: usuario.idUsuario,
    });
  });

  it('el dueño entra con el correo y su clave y recibe menú y permisos', async () => {
    const pedido = cuerpo('dueno@correo.com');
    await http().post('/api/registro').send(pedido).expect(201);
    const res = await http()
      .post('/api/auth/login')
      .send({ usuario: 'DUENO@correo.com', clave: pedido.dueno.clave })
      .expect(200);
    expect(res.body).toMatchObject({
      estado: 'OK',
      usuario: { debeCambiarClave: false, rol: ROL_DUENO },
    });
    expect((res.body.menu as unknown[]).length).toBeGreaterThan(0);
    expect((res.body.permisos as unknown[]).length).toBeGreaterThan(0);
  });

  it('normaliza el correo antes de guardarlo (B4)', async () => {
    await http()
      .post('/api/registro')
      .send(cuerpo('  Maria.Lopez@Correo.COM '))
      .expect(201);
    const usuario = await dataSource.getRepository(Usuario).findOneByOrFail({
      usuario: 'maria.lopez@correo.com',
    });
    const persona = await dataSource.getRepository(Persona).findOneByOrFail({
      idPersona: usuario.idPersona,
    });
    expect(persona.correo).toBe('maria.lopez@correo.com');
  });

  it('B1: un correo repetido (con otras mayúsculas) da el 409 genérico y no crea nada', async () => {
    await http()
      .post('/api/registro')
      .send(cuerpo('ana@correo.com'))
      .expect(201);
    const negociosAntes = await dataSource.getRepository(Negocio).count();

    const res = await http()
      .post('/api/registro')
      .send(cuerpo('ANA@correo.com'))
      .expect(409);
    expect(res.body).toEqual(
      errorApi({
        statusCode: 409,
        message: MENSAJE_REGISTRO_RECHAZADO,
        error: 'Conflict',
      }),
    );
    expect(await dataSource.getRepository(Negocio).count()).toBe(negociosAntes);

    const rechazos = await dataSource.getRepository(Bitacora).find({
      where: { evento: EVENTOS_BITACORA.REGISTRO_RECHAZADO },
    });
    expect(rechazos).toHaveLength(1);
    expect(rechazos[0].idNegocio).toBeNull();
    expect(rechazos[0].detalle).toEqual({
      motivo: 'CORREO_EXISTENTE',
      usuario: 'ana@correo.com',
    });
  });

  it('B4: dos registros simultáneos con el mismo correo: uno gana y el otro da el mismo 409 genérico, no un 500', async () => {
    const [a, b] = await Promise.all([
      http().post('/api/registro').send(cuerpo('carrera@correo.com')),
      http().post('/api/registro').send(cuerpo('carrera@correo.com')),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const perdedor = a.status === 409 ? a : b;
    expect(perdedor.body.message).toBe(MENSAJE_REGISTRO_RECHAZADO);
    expect(await dataSource.getRepository(Negocio).count()).toBe(1);
    expect(await dataSource.getRepository(Usuario).count()).toBe(1);
  });

  it.each([
    ['más de 12 meses atrás', '2020-01-01'],
    ['un mes posterior al actual', '2099-01-01'],
    ['no es día 1', `${esteMes.slice(0, 8)}15`],
  ])('fecha_inicio %s → 400 y no queda nada', async (_caso, fechaInicio) => {
    await http()
      .post('/api/registro')
      .send(cuerpo('fecha@correo.com', { fechaInicio }))
      .expect(400);
    expect(await dataSource.getRepository(Negocio).count()).toBe(0);
  });

  it('clave débil → 400 y no queda nada', async () => {
    const pedido = cuerpo('debil@correo.com');
    pedido.dueno.clave = 'corta';
    await http().post('/api/registro').send(pedido).expect(400);
    expect(await dataSource.getRepository(Negocio).count()).toBe(0);
  });

  it('un campo no permitido (p. ej. idNegocio) → 400', async () => {
    const pedido = cuerpo('extra@correo.com') as {
      negocio: Record<string, unknown>;
    };
    pedido.negocio.idNegocio = 1;
    await http().post('/api/registro').send(pedido).expect(400);
  });

  it('todo o nada: si falla un paso a mitad de la transacción no queda ni el negocio', async () => {
    // El plan se crea después del negocio, la sucursal y el régimen: si revienta, todo se revierte.
    const fallo = jest
      .spyOn(planInicial, 'crearPlanDeCuentasInicial')
      .mockRejectedValue(new Error('fallo forzado'));
    try {
      await http()
        .post('/api/registro')
        .send(cuerpo('falla@correo.com'))
        .expect(500);
      expect(fallo).toHaveBeenCalledTimes(1);
    } finally {
      fallo.mockRestore();
    }
    for (const entidad of [
      Negocio,
      Sucursal,
      NegocioRegimen,
      Cuenta,
      CategoriaGasto,
      Periodo,
      Correlativo,
      RolUsuario,
      Usuario,
    ]) {
      expect(
        await dataSource
          .getRepository(entidad)
          .count({ where: { idNegocio: Not(IsNull()) } }),
      ).toBe(0);
    }
    expect(
      await dataSource
        .getRepository(Persona)
        .countBy({ correo: 'falla@correo.com' }),
    ).toBe(0);
    // Y no quedó rastro de un negocio registrado.
    expect(
      await dataSource
        .getRepository(Bitacora)
        .countBy({ evento: EVENTOS_BITACORA.NEGOCIO_REGISTRADO }),
    ).toBe(0);
  });

  it('aislamiento: cada negocio tiene su propio plan y sus categorías, y el dueño de A no ve las de B', async () => {
    const pedidoA = cuerpo('a@correo.com');
    const pedidoB = cuerpo('b@correo.com');
    const a = await http().post('/api/registro').send(pedidoA).expect(201);
    const b = await http().post('/api/registro').send(pedidoB).expect(201);

    const cuentas = (idNegocio: number) =>
      dataSource.getRepository(Cuenta).findBy({ idNegocio });
    const cuentasA = await cuentas(a.body.idNegocio as number);
    const cuentasB = await cuentas(b.body.idNegocio as number);
    const idsA = new Set(cuentasA.map((c) => c.idCuenta));
    expect(cuentasB.every((c) => !idsA.has(c.idCuenta))).toBe(true);
    expect(cuentasB.map((c) => c.codigo).sort()).toEqual(
      cuentasA.map((c) => c.codigo).sort(),
    );

    const login = await http()
      .post('/api/auth/login')
      .send({ usuario: 'a@correo.com', clave: pedidoA.dueno.clave })
      .expect(200);
    const lista = await http()
      .get('/api/categorias-gasto')
      .set({ Authorization: `Bearer ${login.body.token as string}` })
      .expect(200);
    const idsCuentaB = new Set(cuentasB.map((c) => c.idCuenta));
    expect(lista.body).toHaveLength(5);
    for (const categoria of lista.body as { cuenta: { idCuenta: number } }[]) {
      expect(idsCuentaB.has(categoria.cuenta.idCuenta)).toBe(false);
    }
  });
});
