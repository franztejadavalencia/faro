import {
  EscenarioCatalogo,
  prepararCatalogo,
} from './utils/catalogo-de-prueba';

interface Prorrateo {
  porcentajes: { idLinea: number; linea: string; porcentaje: string }[];
  suma: string;
  completo: boolean;
}

/** Porcentajes de gastos por línea, criterio `MANUAL_LINEA` (D4, decisiones 143 y 175). */
describe('Prorrateo por línea (e2e)', () => {
  let e: EscenarioCatalogo;
  let l1: number;
  let l2: number;
  let l3: number;
  let lineaDeB: number;

  const ruta = '/api/negocio/prorrateo-lineas';
  const obtener = async (token = e.tokenA) =>
    (await e.http().get(ruta).set(e.en(token)).expect(200)).body as Prorrateo;
  const guardar = (token: string, porcentajes: unknown) =>
    e.http().put(ruta).set(e.en(token)).send({ porcentajes });
  const nueva = async (token: string, nombre: string) =>
    (
      await e
        .http()
        .post('/api/lineas')
        .set(e.en(token))
        .send({ nombre })
        .expect(201)
    ).body.idLinea as number;

  beforeAll(async () => {
    e = await prepararCatalogo();
    l1 = await nueva(e.tokenA, 'Lácteos');
    l2 = await nueva(e.tokenA, 'Abarrotes');
    l3 = await nueva(e.tokenA, 'Bebidas');
    lineaDeB = await nueva(e.tokenB, 'Limpieza');
  });
  afterAll(async () => {
    await e.app.close();
  });

  it('sin porcentajes: vacío, suma 0 e incompleto', async () => {
    expect(await obtener()).toEqual({
      porcentajes: [],
      suma: '0.00',
      completo: false,
    });
  });

  it('guarda un juego que suma 100 exacto (con centavos) y lo devuelve ordenado', async () => {
    const res = await guardar(e.tokenA, [
      { idLinea: l1, porcentaje: '33.33' },
      { idLinea: l2, porcentaje: '33.33' },
      { idLinea: l3, porcentaje: '33.34' },
    ]).expect(200);
    expect(res.body).toMatchObject({ suma: '100.00', completo: true });
    expect((res.body as Prorrateo).porcentajes.map((p) => p.linea)).toEqual([
      'Abarrotes',
      'Bebidas',
      'Lácteos',
    ]);
  });

  it('rechaza lo que no suma 100, repetidas, fuera de rango y mal formadas (400)', async () => {
    for (const juego of [
      [{ idLinea: l1, porcentaje: '50' }],
      [
        { idLinea: l1, porcentaje: '50.01' },
        { idLinea: l2, porcentaje: '50' },
      ],
      [
        { idLinea: l1, porcentaje: '50' },
        { idLinea: l1, porcentaje: '50' },
      ],
      [
        { idLinea: l1, porcentaje: '0' },
        { idLinea: l2, porcentaje: '100' },
      ],
      [{ idLinea: l1, porcentaje: '100.5' }],
      [{ idLinea: l1, porcentaje: '33.333' }],
      [{ idLinea: l1, porcentaje: '-5' }],
      [],
    ]) {
      await guardar(e.tokenA, juego).expect(400);
    }
    expect((await obtener()).suma).toBe('100.00');
  });

  it('el mensaje dice cuánto suman', async () => {
    const res = await guardar(e.tokenA, [
      { idLinea: l1, porcentaje: '60' },
    ]).expect(400);
    expect(res.body.message).toBe(
      'Los porcentajes deben sumar 100 (suman 60.00).',
    );
  });

  it('un PUT reemplaza el juego completo: las líneas que no vienen quedan sin porcentaje', async () => {
    await guardar(e.tokenA, [
      { idLinea: l1, porcentaje: '70' },
      { idLinea: l2, porcentaje: '30' },
    ]).expect(200);
    const juego = await obtener();
    expect(juego.porcentajes.map((p) => p.idLinea).sort()).toEqual(
      [l1, l2].sort(),
    );
    expect(juego.completo).toBe(true);
  });

  it('desactivar una línea con porcentaje deja el juego incompleto (R1)', async () => {
    await e.http().delete(`/api/lineas/${l2}`).set(e.en(e.tokenA)).expect(200);
    expect(await obtener()).toMatchObject({ suma: '70.00', completo: false });
    // Un nuevo PUT que sume 100 lo repara; la línea desactivada ya no se admite.
    await guardar(e.tokenA, [
      { idLinea: l1, porcentaje: '50' },
      { idLinea: l2, porcentaje: '50' },
    ]).expect(404);
    await guardar(e.tokenA, [
      { idLinea: l1, porcentaje: '60' },
      { idLinea: l3, porcentaje: '40' },
    ]).expect(200);
    expect((await obtener()).completo).toBe(true);
  });

  it('solo se guarda con permiso de editar el negocio: el Empleado no ve ni guarda (403)', async () => {
    await e.http().get(ruta).set(e.en(e.tokenEmpleadoA)).expect(403);
    await guardar(e.tokenEmpleadoA, [
      { idLinea: l1, porcentaje: '100' },
    ]).expect(403);
  });

  describe('aislamiento A/B (decisión 30)', () => {
    it('B no ve el juego de A ni usa una línea de A (404)', async () => {
      expect(await obtener(e.tokenB)).toMatchObject({ porcentajes: [] });
      await guardar(e.tokenB, [{ idLinea: l1, porcentaje: '100' }]).expect(404);
      await guardar(e.tokenB, [
        { idLinea: lineaDeB, porcentaje: '100' },
      ]).expect(200);
      // El PUT de B no tocó el juego de A.
      expect((await obtener()).completo).toBe(true);
    });

    it('la base rechaza una línea de otro negocio (FK compuesta, 23503) y un porcentaje fuera de rango (23514)', async () => {
      await expect(
        e.dataSource.query(
          `INSERT INTO prorrateo_linea (id_negocio, id_linea, porcentaje) VALUES ($1, $2, 10)`,
          [e.negocioB.idNegocio, l1],
        ),
      ).rejects.toMatchObject({ code: '23503' });
      for (const valor of ['0', '100.01']) {
        await expect(
          e.dataSource.query(
            `INSERT INTO prorrateo_linea (id_negocio, id_linea, porcentaje) VALUES ($1, $2, ${valor})`,
            [e.negocioA.idNegocio, l3],
          ),
        ).rejects.toMatchObject({ code: '23514' });
      }
    });

    it('un solo porcentaje activo por línea (único parcial, 23505)', async () => {
      await expect(
        e.dataSource.query(
          `INSERT INTO prorrateo_linea (id_negocio, id_linea, porcentaje) VALUES ($1, $2, 10)`,
          [e.negocioA.idNegocio, l1],
        ),
      ).rejects.toMatchObject({ code: '23505' });
    });
  });
});
