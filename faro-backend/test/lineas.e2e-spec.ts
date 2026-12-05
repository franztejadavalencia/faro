import {
  prepararCatalogo,
  EscenarioCatalogo,
} from './utils/catalogo-de-prueba';

interface Linea {
  idLinea: number;
  nombre: string;
  activa: boolean;
}
interface Pagina<T> {
  items: T[];
  total: number;
  pagina: number;
  tamano: number;
}

/** Líneas de productos (D4, spec §4.4). */
describe('Líneas (e2e)', () => {
  let e: EscenarioCatalogo;
  let lacteos: Linea;

  beforeAll(async () => {
    e = await prepararCatalogo();
  });
  afterAll(async () => {
    await e.app.close();
  });

  const lista = async (token: string, query = '') =>
    (await e.http().get(`/api/lineas${query}`).set(e.en(token)).expect(200))
      .body as Pagina<Linea>;

  it('crear: recorta el nombre y la lista la devuelve activa', async () => {
    const res = await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenA))
      .send({ nombre: '  Lácteos ' })
      .expect(201);
    lacteos = res.body as Linea;
    expect(lacteos).toMatchObject({ nombre: 'Lácteos', activa: true });
    expect((await lista(e.tokenA)).items.map((l) => l.nombre)).toEqual([
      'Lácteos',
    ]);
  });

  it('el nombre es único entre las activas sin distinguir mayúsculas (409), también al renombrar', async () => {
    await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenA))
      .send({ nombre: 'LÁCTEOS' })
      .expect(409);
    const otra = (
      await e
        .http()
        .post('/api/lineas')
        .set(e.en(e.tokenA))
        .send({ nombre: 'Bebidas' })
        .expect(201)
    ).body as Linea;
    await e
      .http()
      .patch(`/api/lineas/${otra.idLinea}`)
      .set(e.en(e.tokenA))
      .send({ nombre: 'lácteos' })
      .expect(409);
    await e
      .http()
      .patch(`/api/lineas/${otra.idLinea}`)
      .set(e.en(e.tokenA))
      .send({ nombre: 'Bebidas frías' })
      .expect(200);
  });

  it('renombrar, desactivar y reactivar dejan usuario_modificacion (C1)', async () => {
    const modificacion = async () =>
      (
        await e.dataSource.query<{ usuario_modificacion: number | null }[]>(
          'SELECT usuario_modificacion FROM linea WHERE id_linea = $1',
          [lacteos.idLinea],
        )
      )[0].usuario_modificacion;
    const borrar = () =>
      e.dataSource.query(
        'UPDATE linea SET usuario_modificacion = NULL WHERE id_linea = $1',
        [lacteos.idLinea],
      );
    await borrar();
    await e
      .http()
      .patch(`/api/lineas/${lacteos.idLinea}`)
      .set(e.en(e.tokenA))
      .send({ nombre: 'Lácteos y huevos' })
      .expect(200);
    expect(await modificacion()).not.toBeNull();
    await borrar();
    await e
      .http()
      .delete(`/api/lineas/${lacteos.idLinea}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect(await modificacion()).not.toBeNull();
    await borrar();
    await e
      .http()
      .post(`/api/lineas/${lacteos.idLinea}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(201);
    expect(await modificacion()).not.toBeNull();
    await e
      .http()
      .patch(`/api/lineas/${lacteos.idLinea}`)
      .set(e.en(e.tokenA))
      .send({ nombre: 'Lácteos' })
      .expect(200);
  });

  it('el nombre se repite entre negocios', async () => {
    await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenB))
      .send({ nombre: 'Lácteos' })
      .expect(201);
  });

  it('filtra por nombre y pagina', async () => {
    expect((await lista(e.tokenA, '?q=lác')).items).toHaveLength(1);
    const pagina = await lista(e.tokenA, '?tamano=1&pagina=2');
    expect(pagina).toMatchObject({ total: 2, pagina: 2, tamano: 1 });
    expect(pagina.items).toHaveLength(1);
  });

  it('desactivar y reactivar; incluirInactivas las muestra', async () => {
    const res = await e
      .http()
      .delete(`/api/lineas/${lacteos.idLinea}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect(res.body).toMatchObject({ activa: false });
    expect((await lista(e.tokenA)).items).toHaveLength(1);
    expect(
      (await lista(e.tokenA, '?incluirInactivas=true')).items,
    ).toHaveLength(2);
    await e
      .http()
      .post(`/api/lineas/${lacteos.idLinea}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(201);
  });

  it('reactivar con el nombre ya tomado por otra activa → 409', async () => {
    await e
      .http()
      .delete(`/api/lineas/${lacteos.idLinea}`)
      .set(e.en(e.tokenA))
      .expect(200);
    await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenA))
      .send({ nombre: 'Lácteos' })
      .expect(201);
    await e
      .http()
      .post(`/api/lineas/${lacteos.idLinea}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(409);
  });

  it('el Empleado solo ve: crear, editar y desactivar dan 403', async () => {
    await e.http().get('/api/lineas').set(e.en(e.tokenEmpleadoA)).expect(200);
    await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenEmpleadoA))
      .send({ nombre: 'X' })
      .expect(403);
    await e
      .http()
      .delete(`/api/lineas/${lacteos.idLinea}`)
      .set(e.en(e.tokenEmpleadoA))
      .expect(403);
  });

  it('aislamiento A/B: B no ve, no obtiene, no edita ni desactiva una línea de A', async () => {
    const deB = await lista(e.tokenB, '?incluirInactivas=true');
    expect(deB.items.map((l) => l.idLinea)).not.toContain(lacteos.idLinea);
    const id = lacteos.idLinea;
    const token = e.en(e.tokenB);
    await e.http().get(`/api/lineas/${id}`).set(token).expect(404);
    await e
      .http()
      .patch(`/api/lineas/${id}`)
      .set(token)
      .send({ nombre: 'Z' })
      .expect(404);
    await e.http().delete(`/api/lineas/${id}`).set(token).expect(404);
    await e.http().post(`/api/lineas/${id}/reactivar`).set(token).expect(404);
  });

  it('valida el cuerpo: nombre vacío y campos de más → 400', async () => {
    await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenA))
      .send({ nombre: '   ' })
      .expect(400);
    await e
      .http()
      .post('/api/lineas')
      .set(e.en(e.tokenA))
      .send({ nombre: 'Q', idNegocio: 99 })
      .expect(400);
  });
});
