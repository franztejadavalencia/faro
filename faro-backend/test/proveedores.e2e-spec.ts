import { Persona } from '../src/seguridad/entities/persona.entity';
import {
  EscenarioCatalogo,
  prepararCatalogo,
} from './utils/catalogo-de-prueba';

interface Proveedor {
  idProveedor: number;
  idPersona: number;
  nombre: string;
  tipo: string;
  tipoDocumento: string | null;
  documento: string | null;
  notas: string | null;
  activo: boolean;
}
interface Pagina<T> {
  items: T[];
  total: number;
}

/** Proveedores sobre `persona` (D4, decisión 43). */
describe('Proveedores (e2e)', () => {
  let e: EscenarioCatalogo;
  let ana: Proveedor;
  let empresa: Proveedor;
  let esUsuario: Proveedor;

  const crear = (token: string, cuerpo: Record<string, unknown>) =>
    e.http().post('/api/proveedores').set(e.en(token)).send(cuerpo);
  const lista = async (token: string, query = '') =>
    (
      await e
        .http()
        .get(`/api/proveedores${query}`)
        .set(e.en(token))
        .expect(200)
    ).body as Pagina<Proveedor>;
  const personasDeA = () =>
    e.dataSource.getRepository(Persona).countBy({
      idNegocio: e.negocioA.idNegocio,
    });

  beforeAll(async () => {
    e = await prepararCatalogo();
  });
  afterAll(async () => {
    await e.app.close();
  });

  it('crear con una persona nueva: crea persona y proveedor juntos', async () => {
    const antes = await personasDeA();
    const res = await crear(e.tokenA, {
      persona: {
        nombre: 'Ana',
        paterno: 'Quispe',
        tipoDocumento: 'CI',
        documento: '1234567',
        telefono: '70000000',
      },
      notas: 'Entrega los martes',
    }).expect(201);
    ana = res.body as Proveedor;
    expect(ana).toMatchObject({
      nombre: 'Ana Quispe',
      tipo: 'NATURAL',
      tipoDocumento: 'CI',
      documento: '1234567',
      notas: 'Entrega los martes',
      activo: true,
    });
    expect(await personasDeA()).toBe(antes + 1);
  });

  it('una empresa (JURIDICA) lleva razón social y NIT, sin apellidos', async () => {
    const res = await crear(e.tokenA, {
      persona: {
        tipo: 'JURIDICA',
        nombre: 'Distribuidora Andina S.R.L.',
        tipoDocumento: 'NIT',
        documento: '102030405',
      },
    }).expect(201);
    empresa = res.body as Proveedor;
    expect(empresa).toMatchObject({
      nombre: 'Distribuidora Andina S.R.L.',
      tipo: 'JURIDICA',
    });
    await crear(e.tokenA, {
      persona: { tipo: 'JURIDICA', nombre: 'Otra S.A.', paterno: 'X' },
    }).expect(400);
  });

  it('exige una persona existente o una nueva, no ambas ni ninguna (400)', async () => {
    await crear(e.tokenA, {}).expect(400);
    await crear(e.tokenA, {
      idPersona: ana.idPersona,
      persona: { nombre: 'Z' },
    }).expect(400);
  });

  it('una persona solo es proveedor activo una vez (409) y el documento no se repite', async () => {
    await crear(e.tokenA, { idPersona: ana.idPersona }).expect(409);
    await crear(e.tokenA, {
      persona: {
        nombre: 'Otra Ana',
        tipoDocumento: 'CI',
        documento: '1234567',
      },
    }).expect(409);
  });

  it('un alta rechazada (documento repetido) no crea persona ni proveedor', async () => {
    const antes = await personasDeA();
    // Documento repetido: la persona ni se crea, y el proveedor tampoco.
    await crear(e.tokenA, {
      persona: { nombre: 'Falla', tipoDocumento: 'CI', documento: '1234567' },
    }).expect(409);
    expect(await personasDeA()).toBe(antes);
  });

  it('buscar personas por documento o nombre, con la marca esProveedor', async () => {
    const porNombre = (
      await e
        .http()
        .get('/api/proveedores/personas?q=quispe')
        .set(e.en(e.tokenA))
        .expect(200)
    ).body as { idPersona: number; esProveedor: boolean }[];
    expect(porNombre).toEqual([
      expect.objectContaining({ idPersona: ana.idPersona, esProveedor: true }),
    ]);
    await e
      .http()
      .get('/api/proveedores/personas?q=a')
      .set(e.en(e.tokenA))
      .expect(400);
  });

  it('una persona que no es proveedor (p. ej. el Dueño) se puede dar de alta por idPersona', async () => {
    const personas = (
      await e
        .http()
        .get('/api/proveedores/personas?q=Persona')
        .set(e.en(e.tokenA))
        .expect(200)
    ).body as { idPersona: number; esProveedor: boolean }[];
    const libre = personas.find((p) => !p.esProveedor)!;
    const res = await crear(e.tokenA, { idPersona: libre.idPersona }).expect(
      201,
    );
    expect(res.body).toMatchObject({ idPersona: libre.idPersona });
    esUsuario = res.body as Proveedor;
  });

  it('si la persona es un usuario del negocio, el PATCH solo acepta notas (409 con persona)', async () => {
    await e
      .http()
      .patch(`/api/proveedores/${esUsuario.idProveedor}`)
      .set(e.en(e.tokenA))
      .send({ persona: { nombre: 'Cambiado' } })
      .expect(409)
      .expect((r) =>
        expect(r.body.message).toBe(
          'Esta persona es un usuario del negocio: sus datos se editan en Usuarios.',
        ),
      );
    const igual = await e
      .http()
      .get(`/api/proveedores/${esUsuario.idProveedor}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect(igual.body.nombre).toBe(esUsuario.nombre);
    await e
      .http()
      .patch(`/api/proveedores/${esUsuario.idProveedor}`)
      .set(e.en(e.tokenA))
      .send({ notas: 'Sigue siendo proveedor' })
      .expect(200);
  });

  it('actualizar y desactivar dejan usuario_modificacion (el subscriber audita la instancia)', async () => {
    const id = esUsuario.idProveedor;
    const usuarioModificacion = async () =>
      (
        await e.dataSource.query<{ usuario_modificacion: number | null }[]>(
          'SELECT usuario_modificacion FROM proveedor WHERE id_proveedor = $1',
          [id],
        )
      )[0].usuario_modificacion;
    // La nota del test anterior ya pasó por el subscriber.
    expect(await usuarioModificacion()).not.toBeNull();
    await e.dataSource.query(
      'UPDATE proveedor SET usuario_modificacion = NULL WHERE id_proveedor = $1',
      [id],
    );
    await e
      .http()
      .delete(`/api/proveedores/${id}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect(await usuarioModificacion()).not.toBeNull();
    await e.dataSource.query(
      'UPDATE proveedor SET usuario_modificacion = NULL WHERE id_proveedor = $1',
      [id],
    );
    await e
      .http()
      .post(`/api/proveedores/${id}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(201);
    expect(await usuarioModificacion()).not.toBeNull();
  });

  it('listar con q y paginación; editar notas y contacto', async () => {
    expect((await lista(e.tokenA, '?q=andina')).items).toHaveLength(1);
    expect((await lista(e.tokenA, '?q=1234567')).items[0].idProveedor).toBe(
      ana.idProveedor,
    );
    expect((await lista(e.tokenA, '?tamano=1')).items).toHaveLength(1);
    const res = await e
      .http()
      .patch(`/api/proveedores/${ana.idProveedor}`)
      .set(e.en(e.tokenA))
      .send({ notas: 'Nuevo', persona: { telefono: '71111111' } })
      .expect(200);
    expect(res.body).toMatchObject({ notas: 'Nuevo' });
    await e
      .http()
      .patch(`/api/proveedores/${empresa.idProveedor}`)
      .set(e.en(e.tokenA))
      .send({ persona: { paterno: 'Perez' } })
      .expect(400);
  });

  it('desactivar y reactivar; reactivar con la persona ya activa en otro proveedor → 409', async () => {
    await e
      .http()
      .delete(`/api/proveedores/${ana.idProveedor}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect((await lista(e.tokenA, '?q=quispe')).total).toBe(0);
    const otro = await crear(e.tokenA, { idPersona: ana.idPersona }).expect(
      201,
    );
    await e
      .http()
      .post(`/api/proveedores/${ana.idProveedor}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(409);
    await e
      .http()
      .delete(`/api/proveedores/${otro.body.idProveedor}`)
      .set(e.en(e.tokenA))
      .expect(200);
    await e
      .http()
      .post(`/api/proveedores/${ana.idProveedor}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(201);
  });

  it('el Empleado no tiene permisos de proveedores (403)', async () => {
    await e
      .http()
      .get('/api/proveedores')
      .set(e.en(e.tokenEmpleadoA))
      .expect(403);
    await crear(e.tokenEmpleadoA, { persona: { nombre: 'X' } }).expect(403);
    await e
      .http()
      .get('/api/proveedores/personas?q=ana')
      .set(e.en(e.tokenEmpleadoA))
      .expect(403);
  });

  describe('aislamiento A/B (decisión 30)', () => {
    it('B no lista, no obtiene, no edita ni desactiva un proveedor de A', async () => {
      expect((await lista(e.tokenB, '?incluirInactivos=true')).total).toBe(0);
      const token = e.en(e.tokenB);
      const id = ana.idProveedor;
      await e.http().get(`/api/proveedores/${id}`).set(token).expect(404);
      await e
        .http()
        .patch(`/api/proveedores/${id}`)
        .set(token)
        .send({ notas: 'x' })
        .expect(404);
      await e.http().delete(`/api/proveedores/${id}`).set(token).expect(404);
      await e
        .http()
        .post(`/api/proveedores/${id}/reactivar`)
        .set(token)
        .expect(404);
    });

    it('B no busca ni referencia una persona de A (404)', async () => {
      const encontradas = (
        await e
          .http()
          .get('/api/proveedores/personas?q=quispe')
          .set(e.en(e.tokenB))
          .expect(200)
      ).body as unknown[];
      expect(encontradas).toEqual([]);
      await crear(e.tokenB, { idPersona: ana.idPersona }).expect(404);
    });

    it('la base rechaza una persona de otro negocio con la FK compuesta (23503)', async () => {
      await expect(
        e.dataSource.query(
          `INSERT INTO proveedor (id_negocio, id_persona) VALUES ($1, $2)`,
          [e.negocioB.idNegocio, ana.idPersona],
        ),
      ).rejects.toMatchObject({ code: '23503' });
    });
  });
});
