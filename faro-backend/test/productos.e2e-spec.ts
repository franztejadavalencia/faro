import {
  EscenarioCatalogo,
  prepararCatalogo,
} from './utils/catalogo-de-prueba';

interface Producto {
  idProducto: number;
  codigo: string;
  nombre: string;
  unidad: string;
  precioVenta: string;
  stockMinimo: string;
  activo: boolean;
  linea: { idLinea: number; nombre: string; activa: boolean };
  stock: string;
  costoPromedio?: string;
  valor?: string;
}
interface Pagina<T> {
  items: T[];
  total: number;
}

/** Productos del catálogo (D4, spec §4.4). */
describe('Productos (e2e)', () => {
  let e: EscenarioCatalogo;
  let idLineaA: number;
  let idLineaB: number;
  let leche: Producto;

  const crear = (token: string, cuerpo: Record<string, unknown>) =>
    e.http().post('/api/productos').set(e.en(token)).send(cuerpo);
  const lista = async (token: string, query = '') =>
    (await e.http().get(`/api/productos${query}`).set(e.en(token)).expect(200))
      .body as Pagina<Producto>;

  beforeAll(async () => {
    e = await prepararCatalogo();
    const linea = async (token: string, nombre: string) =>
      (
        await e
          .http()
          .post('/api/lineas')
          .set(e.en(token))
          .send({ nombre })
          .expect(201)
      ).body.idLinea as number;
    idLineaA = await linea(e.tokenA, 'Lácteos');
    idLineaB = await linea(e.tokenB, 'Abarrotes');
  });
  afterAll(async () => {
    await e.app.close();
  });

  it('crear: devuelve montos y cantidades con su escala y la línea', async () => {
    const res = await crear(e.tokenA, {
      codigo: ' LEC-001 ',
      nombre: 'Leche 1 L',
      idLinea: idLineaA,
      unidad: 'LITRO',
      precioVenta: '8.5',
      stockMinimo: '2.5',
    }).expect(201);
    leche = res.body as Producto;
    expect(leche).toMatchObject({
      codigo: 'LEC-001',
      nombre: 'Leche 1 L',
      unidad: 'LITRO',
      precioVenta: '8.50',
      stockMinimo: '2.500',
      activo: true,
      linea: { idLinea: idLineaA, nombre: 'Lácteos', activa: true },
    });
  });

  it('por defecto es por UNIDAD con stock mínimo 0', async () => {
    const res = await crear(e.tokenA, {
      codigo: 'QUE-001',
      nombre: 'Queso',
      idLinea: idLineaA,
      precioVenta: '30',
    }).expect(201);
    expect(res.body).toMatchObject({ unidad: 'UNIDAD', stockMinimo: '0.000' });
  });

  it('con UNIDAD el stock mínimo es entero (400), también al cambiar la unidad', async () => {
    await crear(e.tokenA, {
      codigo: 'X-1',
      nombre: 'X',
      idLinea: idLineaA,
      precioVenta: '1',
      stockMinimo: '1.5',
    }).expect(400);
    await e
      .http()
      .patch(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .send({ unidad: 'UNIDAD' })
      .expect(400);
  });

  it('valida los números: negativos, texto, demasiados decimales → 400', async () => {
    for (const precioVenta of ['-1', 'abc', '1.234', '']) {
      await crear(e.tokenA, {
        codigo: 'N-1',
        nombre: 'N',
        idLinea: idLineaA,
        precioVenta,
      }).expect(400);
    }
    await crear(e.tokenA, {
      codigo: 'N-1',
      nombre: 'N',
      idLinea: idLineaA,
      precioVenta: '1',
      unidad: 'DOCENA',
    }).expect(400);
  });

  it('el código es único entre los activos sin distinguir mayúsculas (409)', async () => {
    await crear(e.tokenA, {
      codigo: 'lec-001',
      nombre: 'Otra leche',
      idLinea: idLineaA,
      precioVenta: '9',
    }).expect(409);
    await crear(e.tokenB, {
      codigo: 'LEC-001',
      nombre: 'Leche de B',
      idLinea: idLineaB,
      precioVenta: '9',
    }).expect(201);
  });

  it('editar: cambia campos y valida el código nuevo', async () => {
    const res = await e
      .http()
      .patch(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .send({ nombre: 'Leche entera 1 L', precioVenta: '9.00' })
      .expect(200);
    expect(res.body).toMatchObject({
      nombre: 'Leche entera 1 L',
      precioVenta: '9.00',
      codigo: 'LEC-001',
    });
    await e
      .http()
      .patch(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .send({ codigo: 'QUE-001' })
      .expect(409);
  });

  it('editar, desactivar y reactivar dejan usuario_modificacion (C1)', async () => {
    const modificacion = async () =>
      (
        await e.dataSource.query<{ usuario_modificacion: number | null }[]>(
          'SELECT usuario_modificacion FROM producto WHERE id_producto = $1',
          [leche.idProducto],
        )
      )[0].usuario_modificacion;
    const borrar = () =>
      e.dataSource.query(
        'UPDATE producto SET usuario_modificacion = NULL WHERE id_producto = $1',
        [leche.idProducto],
      );
    await borrar();
    await e
      .http()
      .patch(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .send({ precioVenta: '9.50' })
      .expect(200);
    expect(await modificacion()).not.toBeNull();
    await borrar();
    await e
      .http()
      .delete(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect(await modificacion()).not.toBeNull();
    await borrar();
    await e
      .http()
      .post(`/api/productos/${leche.idProducto}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(201);
    expect(await modificacion()).not.toBeNull();
    await e
      .http()
      .patch(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .send({ precioVenta: '9.00' })
      .expect(200);
  });

  it('búsqueda del POS por código o nombre, por línea y paginada', async () => {
    expect(
      (await lista(e.tokenA, '?q=que')).items.map((p) => p.codigo),
    ).toEqual(['QUE-001']);
    expect((await lista(e.tokenA, '?q=leche')).total).toBe(1);
    expect((await lista(e.tokenA, `?idLinea=${idLineaA}`)).total).toBe(2);
    const pagina = await lista(e.tokenA, '?tamano=1');
    expect(pagina).toMatchObject({ total: 2 });
    expect(pagina.items).toHaveLength(1);
    expect((await lista(e.tokenA, '?q=%25')).total).toBe(0);
  });

  it('desactivar: sale de la lista; reactivar revalida código y línea', async () => {
    await e
      .http()
      .delete(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenA))
      .expect(200);
    expect((await lista(e.tokenA)).total).toBe(1);
    expect((await lista(e.tokenA, '?incluirInactivos=true')).total).toBe(2);
    // Otro activo toma el código: reactivar → 409.
    await crear(e.tokenA, {
      codigo: 'LEC-001',
      nombre: 'Leche nueva',
      idLinea: idLineaA,
      precioVenta: '9',
    }).expect(201);
    await e
      .http()
      .post(`/api/productos/${leche.idProducto}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(409);
  });

  it('un producto no se reactiva con su línea desactivada', async () => {
    const idLinea = (
      await e
        .http()
        .post('/api/lineas')
        .set(e.en(e.tokenA))
        .send({ nombre: 'Temporal' })
        .expect(201)
    ).body.idLinea as number;
    const id = (
      await crear(e.tokenA, {
        codigo: 'T-1',
        nombre: 'T',
        idLinea,
        precioVenta: '1',
      }).expect(201)
    ).body.idProducto as number;
    await e
      .http()
      .delete(`/api/productos/${id}`)
      .set(e.en(e.tokenA))
      .expect(200);
    await e
      .http()
      .delete(`/api/lineas/${idLinea}`)
      .set(e.en(e.tokenA))
      .expect(200);
    await e
      .http()
      .post(`/api/productos/${id}/reactivar`)
      .set(e.en(e.tokenA))
      .expect(409);
  });

  it('una línea con productos activos no se desactiva (409)', async () => {
    await e
      .http()
      .delete(`/api/lineas/${idLineaA}`)
      .set(e.en(e.tokenA))
      .expect(409);
  });

  it('el Empleado ve (productos.ver) pero no crea, edita ni desactiva', async () => {
    await e
      .http()
      .get('/api/productos')
      .set(e.en(e.tokenEmpleadoA))
      .expect(200);
    await crear(e.tokenEmpleadoA, {
      codigo: 'E-1',
      nombre: 'E',
      idLinea: idLineaA,
      precioVenta: '1',
    }).expect(403);
    await e
      .http()
      .delete(`/api/productos/${leche.idProducto}`)
      .set(e.en(e.tokenEmpleadoA))
      .expect(403);
  });

  describe('aislamiento A/B (decisión 30)', () => {
    it('B no lista, no obtiene, no edita ni desactiva un producto de A', async () => {
      const deB = await lista(e.tokenB, '?incluirInactivos=true');
      expect(deB.items.map((p) => p.nombre)).toEqual(['Leche de B']);
      const token = e.en(e.tokenB);
      const id = leche.idProducto;
      await e.http().get(`/api/productos/${id}`).set(token).expect(404);
      await e
        .http()
        .patch(`/api/productos/${id}`)
        .set(token)
        .send({ nombre: 'Z' })
        .expect(404);
      await e.http().delete(`/api/productos/${id}`).set(token).expect(404);
      await e
        .http()
        .post(`/api/productos/${id}/reactivar`)
        .set(token)
        .expect(404);
    });

    it('B no crea ni mueve un producto a una línea de A (404)', async () => {
      await crear(e.tokenB, {
        codigo: 'B-2',
        nombre: 'B2',
        idLinea: idLineaA,
        precioVenta: '1',
      }).expect(404);
      const propio = (await lista(e.tokenB)).items[0];
      await e
        .http()
        .patch(`/api/productos/${propio.idProducto}`)
        .set(e.en(e.tokenB))
        .send({ idLinea: idLineaA })
        .expect(404);
    });

    it('la base rechaza una línea de otro negocio con la FK compuesta (23503)', async () => {
      const idNegocioB = e.negocioB.idNegocio;
      await expect(
        e.dataSource.query(
          `INSERT INTO producto (id_negocio, id_linea, codigo, nombre, precio_venta) VALUES ($1, $2, 'SQL-1', 'Directo', 1)`,
          [idNegocioB, idLineaA],
        ),
      ).rejects.toMatchObject({ code: '23503' });
    });
  });

  it('CHECKs de la base: precio, stock mínimo y unidad', async () => {
    const insertar = (columnas: string, valores: string) =>
      e.dataSource.query(
        `INSERT INTO producto (id_negocio, id_linea, codigo, nombre, ${columnas}) VALUES ($1, $2, $3, 'Directo', ${valores})`,
        [e.negocioA.idNegocio, idLineaA, `SQL-${Math.random()}`],
      );
    await expect(insertar('precio_venta', '-1')).rejects.toMatchObject({
      code: '23514',
    });
    await expect(
      insertar('precio_venta, stock_minimo', '1, -1'),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      insertar('precio_venta, unidad', "1, 'DOCENA'"),
    ).rejects.toMatchObject({ code: '23514' });
  });

  describe('stock y costos (D7, decisiones 183, 197 y 198)', () => {
    /** Un producto nuevo de A con su existencia en la sucursal principal (por SQL). */
    const conStock = async (
      codigo: string,
      cantidad: string,
      valor: string,
      promedio: string,
    ) => {
      const producto = (
        await crear(e.tokenA, {
          codigo,
          nombre: codigo,
          idLinea: idLineaA,
          precioVenta: '10',
        }).expect(201)
      ).body as Producto;
      await e.dataSource.query(
        `INSERT INTO existencia (id_negocio, id_producto, id_sucursal, cantidad, valor, costo_promedio)
         SELECT $1, $2, id_sucursal, $3, $4, $5 FROM sucursal WHERE id_negocio = $1 AND es_principal`,
        [e.negocioA.idNegocio, producto.idProducto, cantidad, valor, promedio],
      );
      return producto;
    };

    it('sin existencia: stock, costo y valor en 0 con su escala', async () => {
      const res = await crear(e.tokenA, {
        codigo: 'SIN-STOCK',
        nombre: 'Sin stock',
        idLinea: idLineaA,
        precioVenta: '1',
      }).expect(201);
      expect(res.body).toMatchObject({
        stock: '0.000',
        costoPromedio: '0.0000',
        valor: '0.00',
      });
    });

    it('el Dueño ve stock, costo promedio y valor; el Empleado (sin ver_costos) solo el stock', async () => {
      const producto = await conStock('STK-1', '3', '10.00', '3.3333');
      const dueno = await e
        .http()
        .get(`/api/productos/${producto.idProducto}`)
        .set(e.en(e.tokenA))
        .expect(200);
      expect(dueno.body).toMatchObject({
        stock: '3.000',
        costoPromedio: '3.3333',
        valor: '10.00',
      });
      const empleado = await e
        .http()
        .get(`/api/productos/${producto.idProducto}`)
        .set(e.en(e.tokenEmpleadoA))
        .expect(200);
      expect(empleado.body.stock).toBe('3.000');
      expect(empleado.body).not.toHaveProperty('costoPromedio');
      expect(empleado.body).not.toHaveProperty('valor');
      const listaEmpleado = await lista(e.tokenEmpleadoA, '?q=STK-1');
      expect(listaEmpleado.items[0].stock).toBe('3.000');
      expect(listaEmpleado.items[0]).not.toHaveProperty('costoPromedio');
      const listaDueno = await lista(e.tokenA, '?q=STK-1');
      expect(listaDueno.items[0]).toMatchObject({
        costoPromedio: '3.3333',
        valor: '10.00',
      });
    });

    it('desactivar con stock → 409; con stock 0 se desactiva', async () => {
      const producto = await conStock('STK-2', '1.5', '4.50', '3.0000');
      const res = await e
        .http()
        .delete(`/api/productos/${producto.idProducto}`)
        .set(e.en(e.tokenA))
        .expect(409);
      expect(res.body.message).toBe(
        'El producto tiene stock (1,500): ajústelo a 0 antes de desactivarlo.',
      );
      await e.dataSource.query(
        'UPDATE existencia SET cantidad = 0, valor = 0 WHERE id_producto = $1',
        [producto.idProducto],
      );
      const desactivado = await e
        .http()
        .delete(`/api/productos/${producto.idProducto}`)
        .set(e.en(e.tokenA))
        .expect(200);
      expect(desactivado.body).toMatchObject({ activo: false, stock: '0.000' });
    });
  });
});
