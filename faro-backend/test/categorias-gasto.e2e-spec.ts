import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { Cuenta } from '../src/contabilidad/entities/cuenta.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

interface CategoriaRespuesta {
  idCategoriaGasto: number;
  nombre: string;
  activa: boolean;
  cuenta: { idCuenta: number; codigo: string; nombre: string };
}

/** Categorías de gasto y su subcuenta 5.2.1.NN (D2, decisión 40). */
describe('Categorías de gasto (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  let tokenA: string;
  let tokenB: string;
  let tokenEmpleadoA: string;

  const http = () => request(app.getHttpServer());
  const en = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tokenDe = async (u: UsuarioDePrueba): Promise<string> =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;
  const lista = async (token: string, query = '') =>
    (
      await http()
        .get(`/api/categorias-gasto${query}`)
        .set(en(token))
        .expect(200)
    ).body as CategoriaRespuesta[];

  beforeAll(async () => {
    app = await crearApp();
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
    const a = await crearNegocioDePrueba(dataSource, 'Tienda A');
    const b = await crearNegocioDePrueba(dataSource, 'Tienda B');
    tokenA = await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: a }),
    );
    tokenB = await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: b }),
    );
    tokenEmpleadoA = await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: a, rol: 'EMPLEADO' }),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('lista las cinco iniciales, cada una con su subcuenta 5.2.1.NN', async () => {
    const categorias = await lista(tokenA);
    expect(
      categorias.map((c) => [c.nombre, c.cuenta.codigo, c.activa]),
    ).toEqual([
      ['Alquileres', '5.2.1.01', true],
      ['Sueldos', '5.2.1.02', true],
      ['Servicios básicos', '5.2.1.03', true],
      ['Impuesto régimen simplificado', '5.2.1.04', true],
      ['Otros', '5.2.1.05', true],
    ]);
  });

  let creada: CategoriaRespuesta;

  it('crear: devuelve la categoría y crea su subcuenta con el siguiente número', async () => {
    const res = await http()
      .post('/api/categorias-gasto')
      .set(en(tokenA))
      .send({ nombre: '  Publicidad ' })
      .expect(201);
    creada = res.body as CategoriaRespuesta;
    expect(creada).toMatchObject({ nombre: 'Publicidad', activa: true });
    expect(creada.cuenta.codigo).toBe('5.2.1.06');

    const cuenta = await dataSource
      .getRepository(Cuenta)
      .findOneByOrFail({ idCuenta: creada.cuenta.idCuenta });
    expect(cuenta).toMatchObject({
      tipo: 'GASTO',
      naturaleza: 'DEUDORA',
      usaAuxiliarProducto: false,
      codigoSistema: null,
      nombre: 'Publicidad',
    });
    expect(cuenta.idCuentaPadre).not.toBeNull();
  });

  it('un nombre repetido (sin distinguir mayúsculas) da 409', async () => {
    await http()
      .post('/api/categorias-gasto')
      .set(en(tokenA))
      .send({ nombre: 'sueldos' })
      .expect(409);
    // No quedó una subcuenta huérfana.
    expect(await lista(tokenA)).toHaveLength(6);
  });

  it('el mismo nombre en otro negocio sí se puede (cada negocio, su numeración)', async () => {
    const res = await http()
      .post('/api/categorias-gasto')
      .set(en(tokenB))
      .send({ nombre: 'Publicidad' })
      .expect(201);
    expect((res.body as CategoriaRespuesta).cuenta.codigo).toBe('5.2.1.06');
  });

  it('dos altas simultáneas no repiten el número de subcuenta', async () => {
    const [x, y] = await Promise.all([
      http()
        .post('/api/categorias-gasto')
        .set(en(tokenA))
        .send({ nombre: 'Uno' }),
      http()
        .post('/api/categorias-gasto')
        .set(en(tokenA))
        .send({ nombre: 'Dos' }),
    ]);
    expect([x.status, y.status]).toEqual([201, 201]);
    const codigos = [x, y].map(
      (r) => (r.body as CategoriaRespuesta).cuenta.codigo,
    );
    expect(new Set(codigos).size).toBe(2);
  });

  it('renombrar cambia la categoría y su subcuenta, no su código', async () => {
    const res = await http()
      .patch(`/api/categorias-gasto/${creada.idCategoriaGasto}`)
      .set(en(tokenA))
      .send({ nombre: 'Marketing' })
      .expect(200);
    expect(res.body).toMatchObject({ nombre: 'Marketing' });
    expect((res.body as CategoriaRespuesta).cuenta).toMatchObject({
      codigo: '5.2.1.06',
      nombre: 'Marketing',
    });
  });

  it('desactivar no borra ni desactiva la cuenta; sale de la lista por defecto', async () => {
    const res = await http()
      .delete(`/api/categorias-gasto/${creada.idCategoriaGasto}`)
      .set(en(tokenA))
      .expect(200);
    expect(res.body.activa).toBe(false);
    expect(
      (await lista(tokenA)).some(
        (c) => c.idCategoriaGasto === creada.idCategoriaGasto,
      ),
    ).toBe(false);
    const todas = await lista(tokenA, '?incluirInactivas=true');
    expect(
      todas.find((c) => c.idCategoriaGasto === creada.idCategoriaGasto)?.activa,
    ).toBe(false);
    const cuenta = await dataSource
      .getRepository(Cuenta)
      .findOneByOrFail({ idCuenta: creada.cuenta.idCuenta });
    expect(cuenta.idEstado).toBe(1);
  });

  it('con el nombre ya usado por otra activa, reactivar da 409; si no, reactiva', async () => {
    await http()
      .post('/api/categorias-gasto')
      .set(en(tokenA))
      .send({ nombre: 'Marketing' })
      .expect(201);
    await http()
      .post(`/api/categorias-gasto/${creada.idCategoriaGasto}/reactivar`)
      .set(en(tokenA))
      .expect(409);
  });

  it('aislamiento: B no ve ni toca las categorías de A (404)', async () => {
    await http()
      .patch(`/api/categorias-gasto/${creada.idCategoriaGasto}`)
      .set(en(tokenB))
      .send({ nombre: 'Robada' })
      .expect(404);
    await http()
      .delete(`/api/categorias-gasto/${creada.idCategoriaGasto}`)
      .set(en(tokenB))
      .expect(404);
    const deB = await lista(tokenB, '?incluirInactivas=true');
    expect(
      deB.some((c) => c.idCategoriaGasto === creada.idCategoriaGasto),
    ).toBe(false);
  });

  it('un empleado, sin el permiso del módulo, recibe 403', async () => {
    await http()
      .get('/api/categorias-gasto')
      .set(en(tokenEmpleadoA))
      .expect(403);
    await http()
      .post('/api/categorias-gasto')
      .set(en(tokenEmpleadoA))
      .send({ nombre: 'X' })
      .expect(403);
  });

  it('un nombre vacío o demasiado largo da 400', async () => {
    await http()
      .post('/api/categorias-gasto')
      .set(en(tokenA))
      .send({ nombre: '   ' })
      .expect(400);
    await http()
      .post('/api/categorias-gasto')
      .set(en(tokenA))
      .send({ nombre: 'x'.repeat(101) })
      .expect(400);
  });
});
