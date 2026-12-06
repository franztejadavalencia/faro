import { randomUUID } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { RelojFijo } from '../src/common/reloj/reloj-fijo';
import { RequestContextService } from '../src/common/services/request-context.service';
import { GastoService } from '../src/gastos/services/gasto.service';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';
import { NegocioNucleo, prepararNegocioNucleo } from './utils/nucleo-de-prueba';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './utils/usuarios-de-prueba';

type Fila = Record<string, unknown>;
const HOY = '2026-12-20';

/** Gastos con asiento, anulación con su fecha y copia de recurrentes (D11, spec §4.7). */
describe('Gastos (e2e)', () => {
  let app: NestExpressApplication;
  let ds: DataSource;
  let a: NegocioNucleo; // General, desde octubre
  let s: NegocioNucleo; // Simplificado
  let b: NegocioNucleo;
  let negocioA: Negocio;
  let otroDeA: UsuarioDePrueba;
  let tokenOtroDeA: string;
  let tokenEmpleadoA: string;
  const tokens = new Map<number, string>();

  const http = () => request(app.getHttpServer());
  const como = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tk = (n: NegocioNucleo) => tokens.get(n.idNegocio)!;
  const login = async (u: { usuario: string; clave: string }) =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;

  const gastar = (n: NegocioNucleo, cuerpo: Fila = {}, token = tk(n)) =>
    http()
      .post('/api/gastos')
      .set(como(token))
      .send({
        fecha: '2026-12-05',
        idCategoriaGasto: n.idCategoriaGasto,
        descripcion: 'Alquiler del local',
        monto: '100',
        conFactura: false,
        medioPago: 'EFECTIVO',
        ...cuerpo,
      });
  const anular = (n: NegocioNucleo, id: number) =>
    http()
      .post(`/api/gastos/${id}/anular`)
      .set(como(tk(n)))
      .send({ motivo: 'Se cargó dos veces' });
  const recurrentes = (n: NegocioNucleo, fecha?: string) =>
    http()
      .get(`/api/gastos/recurrentes${fecha ? `?fecha=${fecha}` : ''}`)
      .set(como(tk(n)))
      .expect(200);
  const copiar = (n: NegocioNucleo, fecha: string, gastos: Fila[]) =>
    http()
      .post('/api/gastos/copiar-recurrentes')
      .set(como(tk(n)))
      .send({ fecha, gastos });

  const cuentaDe = async (idCategoriaGasto: number) =>
    (
      await ds.query<{ id_cuenta: number }[]>(
        'SELECT id_cuenta FROM categoria_gasto WHERE id_categoria_gasto = $1',
        [idCategoriaGasto],
      )
    )[0].id_cuenta;
  const asientosDe = (idGasto: number) =>
    ds.query<Fila[]>(
      `SELECT id_asiento, tipo, fecha::text AS fecha FROM asiento WHERE id_gasto = $1 ORDER BY id_asiento`,
      [idGasto],
    );
  const lineasDeAsiento = (idAsiento: unknown) =>
    ds.query<Fila[]>(
      `SELECT l.id_cuenta, c.codigo_sistema, l.debe, l.haber
         FROM asiento_detalle l JOIN cuenta c ON c.id_cuenta = l.id_cuenta
        WHERE l.id_asiento = $1 ORDER BY l.id_asiento_detalle`,
      [idAsiento],
    );
  const contar = async (sql: string, parametros: unknown[]) =>
    Number((await ds.query<{ n: string }[]>(sql, parametros))[0].n);
  const gastosDe = (n: NegocioNucleo) =>
    contar('SELECT count(*) AS n FROM gasto WHERE id_negocio = $1', [
      n.idNegocio,
    ]);
  const preparar = async (
    nombre: string,
    opciones: {
      regimen?: 'GENERAL' | 'SIMPLIFICADO';
      fechaInicio?: string;
    } = {},
  ) => {
    const negocio = await crearNegocioDePrueba(ds, nombre, {
      fechaInicio: opciones.fechaInicio ?? '2026-11-01',
      regimen: opciones.regimen,
    });
    const dueno = await crearUsuarioDePrueba(ds, { negocio });
    const n = await prepararNegocioNucleo(ds, negocio, dueno.idUsuario);
    tokens.set(n.idNegocio, await login(dueno));
    return { n, negocio };
  };

  beforeAll(async () => {
    app = await crearApp([], { reloj: new RelojFijo(HOY) });
    ds = app.get(DataSource);
    await limpiarBase(ds);
    const conA = await preparar('Tienda A', { fechaInicio: '2026-10-01' });
    a = conA.n;
    negocioA = conA.negocio;
    s = (await preparar('Tienda S', { regimen: 'SIMPLIFICADO' })).n;
    b = (await preparar('Tienda B')).n;
    otroDeA = await crearUsuarioDePrueba(ds, { negocio: negocioA });
    tokenOtroDeA = await login(otroDeA);
    tokenEmpleadoA = await login(
      await crearUsuarioDePrueba(ds, { negocio: negocioA, rol: 'EMPLEADO' }),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('registrar (spec §5.1 y §5.9)', () => {
    it('General con factura: Gasto de la categoría 87 y Crédito fiscal 13 / Caja 100', async () => {
      const res = await gastar(a, {
        conFactura: true,
        numeroFactura: ' 00451 ',
      }).expect(201);
      expect(res.body).toMatchObject({
        fecha: '2026-12-05',
        categoria: { idCategoriaGasto: a.idCategoriaGasto },
        descripcion: 'Alquiler del local',
        regimen: { codigo: 'GENERAL' },
        conFactura: true,
        numeroFactura: '00451',
        medioPago: 'EFECTIVO',
        bruto: '100.00',
        iva: '13.00',
        neto: '87.00',
        esRecurrente: false,
        idGastoOrigen: null,
        anulado: false,
      });
      const [asiento] = await asientosDe(res.body.idGasto);
      expect(asiento).toMatchObject({
        tipo: 'AUTOMATICO',
        fecha: '2026-12-05',
      });
      expect(await lineasDeAsiento(asiento.id_asiento)).toEqual([
        {
          id_cuenta: await cuentaDe(a.idCategoriaGasto),
          codigo_sistema: null,
          debe: '87.00',
          haber: '0.00',
        },
        {
          id_cuenta: a.cuentas.CREDITO_FISCAL_IVA.idCuenta,
          codigo_sistema: 'CREDITO_FISCAL_IVA',
          debe: '13.00',
          haber: '0.00',
        },
        {
          id_cuenta: a.cuentas.CAJA.idCuenta,
          codigo_sistema: 'CAJA',
          debe: '0.00',
          haber: '100.00',
        },
      ]);
    });

    it('sin factura y Simplificado con BANCO: Gasto 100 / Caja o Bancos 100', async () => {
      for (const [n, medioPago, cuenta] of [
        [a, 'EFECTIVO', 'CAJA'],
        [s, 'BANCO', 'BANCOS'],
      ] as const) {
        const res = await gastar(n, { medioPago }).expect(201);
        expect(res.body).toMatchObject({ iva: '0.00', neto: '100.00' });
        const [asiento] = await asientosDe(res.body.idGasto);
        expect(
          (await lineasDeAsiento(asiento.id_asiento)).map((l) => [
            l.codigo_sistema,
            l.debe,
            l.haber,
          ]),
        ).toEqual([
          [null, '100.00', '0.00'],
          [cuenta, '0.00', '100.00'],
        ]);
      }
    });

    it('Simplificado con factura, factura sin factura, monto 0 o sin descripción → 400', async () => {
      const res = await gastar(s, { conFactura: true }).expect(400);
      expect(res.body.message).toContain('no tiene crédito fiscal');
      await gastar(a, { numeroFactura: '12' }).expect(400);
      await gastar(a, { monto: '0' }).expect(400);
      await gastar(a, { descripcion: '   ' }).expect(400);
    });

    it('una categoría de otro negocio o desactivada → 404; fecha futura o de un mes cerrado → 400', async () => {
      await gastar(a, { idCategoriaGasto: b.idCategoriaGasto }).expect(404);
      const [{ id_categoria_gasto: otra }] = await ds.query<
        { id_categoria_gasto: number }[]
      >(
        `SELECT id_categoria_gasto FROM categoria_gasto WHERE id_negocio = $1
          ORDER BY id_categoria_gasto DESC LIMIT 1`,
        [a.idNegocio],
      );
      await ds.query(
        'UPDATE categoria_gasto SET id_estado = 0 WHERE id_categoria_gasto = $1',
        [otra],
      );
      await gastar(a, { idCategoriaGasto: otra }).expect(404);
      await ds.query(
        'UPDATE categoria_gasto SET id_estado = 1 WHERE id_categoria_gasto = $1',
        [otra],
      );
      await gastar(a, { fecha: '2026-12-21' }).expect(400);
    });

    it('el régimen de su fecha (decisión 15): un cambio de régimen no recalcula el gasto anterior', async () => {
      const { n: c } = await preparar('Tienda C');
      const noviembre = await gastar(c, {
        fecha: '2026-11-15',
        conFactura: true,
      }).expect(201);
      await http()
        .post('/api/negocio/regimen')
        .set(como(tk(c)))
        .send({ regimen: 'SIMPLIFICADO', fechaDesde: '2026-12-01' })
        .expect(201);
      await gastar(c, { fecha: '2026-12-02', conFactura: true }).expect(400);
      const otraVez = await http()
        .get(`/api/gastos/${noviembre.body.idGasto}`)
        .set(como(tk(c)))
        .expect(200);
      expect(otraVez.body).toMatchObject({
        regimen: { codigo: 'GENERAL' },
        iva: '13.00',
        neto: '87.00',
      });
    });
  });

  describe('envío con clave (decisión 212)', () => {
    it('el reenvío → 200 con el mismo gasto, sin otro asiento; la clave de otro usuario → 400', async () => {
      const claveEnvio = randomUUID();
      const antes = await gastosDe(a);
      const primera = await gastar(a, { claveEnvio }).expect(201);
      const segunda = await gastar(a, { claveEnvio, monto: '999' }).expect(200);
      expect(segunda.body).toEqual(primera.body);
      expect(await gastosDe(a)).toBe(antes + 1);
      expect(await asientosDe(primera.body.idGasto)).toHaveLength(1);
      const otro = await gastar(a, { claveEnvio }, tokenOtroDeA).expect(400);
      expect(otro.body.message).toBe(
        'La clave de envío ya se usó en otro gasto.',
      );
      // La misma clave en otro negocio es otro gasto.
      await gastar(b, { claveEnvio }).expect(201);
    });
  });

  describe('anulación (decisiones 55, 191 y 203)', () => {
    it('asiento inverso con la fecha del gasto, bitácora; dos veces → 400', async () => {
      const gasto = await gastar(a, {
        fecha: '2026-12-03',
        conFactura: true,
      }).expect(201);
      const idGasto = gasto.body.idGasto as number;
      const res = await anular(a, idGasto).expect(201);
      expect(res.body).toMatchObject({
        anulado: true,
        motivoAnulacion: 'Se cargó dos veces',
        usuarioAnulacion: { idUsuario: a.idUsuario },
      });
      const asientos = await asientosDe(idGasto);
      expect(asientos.map((x) => [x.tipo, x.fecha])).toEqual([
        ['AUTOMATICO', '2026-12-03'],
        ['REVERSION', '2026-12-03'],
      ]);
      expect(
        (await lineasDeAsiento(asientos[1].id_asiento)).map((l) => [
          l.codigo_sistema,
          l.debe,
          l.haber,
        ]),
      ).toEqual([
        [null, '0.00', '87.00'],
        ['CREDITO_FISCAL_IVA', '0.00', '13.00'],
        ['CAJA', '100.00', '0.00'],
      ]);
      const [bitacora] = await ds.query<Fila[]>(
        `SELECT detalle FROM bitacora WHERE evento = 'ANULACION_DOCUMENTO' AND id_negocio = $1
          AND detalle->>'documento' = 'GASTO' AND detalle->>'id' = $2`,
        [a.idNegocio, String(idGasto)],
      );
      expect(bitacora.detalle).toEqual({
        documento: 'GASTO',
        id: idGasto,
        numero: gasto.body.numero,
        fecha: '2026-12-03',
      });
      const otraVez = await anular(a, idGasto).expect(400);
      expect(otraVez.body.message).toBe('Ya se anuló el gasto.');
    });
  });

  describe('copia de recurrentes (decisiones 210 y 211)', () => {
    let alquiler: number;
    let luz: number;
    let unaVez: number;

    beforeAll(async () => {
      alquiler = (
        await gastar(a, {
          fecha: '2026-11-28',
          descripcion: 'Alquiler',
          monto: '1500',
          conFactura: true,
          numeroFactura: '777',
          medioPago: 'BANCO',
          esRecurrente: true,
        }).expect(201)
      ).body.idGasto;
      luz = (
        await gastar(a, {
          fecha: '2026-11-10',
          descripcion: 'Luz',
          monto: '230.40',
          esRecurrente: true,
        }).expect(201)
      ).body.idGasto;
      unaVez = (
        await gastar(a, {
          fecha: '2026-11-12',
          descripcion: 'Pintura del letrero',
          monto: '80',
        }).expect(201)
      ).body.idGasto;
      // Un recurrente anulado no aparece.
      const anulado = await gastar(a, {
        fecha: '2026-11-13',
        descripcion: 'Internet',
        monto: '150',
        esRecurrente: true,
      }).expect(201);
      await anular(a, anulado.body.idGasto).expect(201);
    });

    it('GET /recurrentes: los vigentes del mes anterior, sin copiar', async () => {
      const res = await recurrentes(a);
      expect(res.body.map((g: Fila) => [g.idGasto, g.yaCopiado])).toEqual([
        [luz, false],
        [alquiler, false],
      ]);
      expect(res.body[1]).toMatchObject({
        descripcion: 'Alquiler',
        bruto: '1500.00',
        copia: null,
      });
    });

    it('copia con una fecha, con el monto corregido y sin él; copiar dos veces no duplica', async () => {
      const res = await copiar(a, '2026-12-02', [
        { idGastoOrigen: alquiler },
        { idGastoOrigen: luz, monto: '245.10', esRecurrente: false },
      ]).expect(201);
      expect(res.body.yaCopiados).toEqual([]);
      const [copiaAlquiler, copiaLuz] = res.body.copiados as Fila[];
      expect(copiaAlquiler).toMatchObject({
        fecha: '2026-12-02',
        descripcion: 'Alquiler',
        conFactura: true,
        numeroFactura: null,
        medioPago: 'BANCO',
        bruto: '1500.00',
        iva: '195.00',
        neto: '1305.00',
        esRecurrente: true,
        idGastoOrigen: alquiler,
      });
      expect(copiaLuz).toMatchObject({
        fecha: '2026-12-02',
        bruto: '245.10',
        esRecurrente: false,
        idGastoOrigen: luz,
      });
      expect(copiaAlquiler.numero).not.toBe(copiaLuz.numero);
      expect(await asientosDe(copiaAlquiler.idGasto as number)).toHaveLength(1);

      const lista = await recurrentes(a);
      expect(lista.body.map((g: Fila) => g.yaCopiado)).toEqual([true, true]);
      expect(lista.body[0].copia).toMatchObject({
        idGasto: copiaLuz.idGasto,
        bruto: '245.10',
      });

      const antes = await gastosDe(a);
      const otraVez = await copiar(a, '2026-12-15', [
        { idGastoOrigen: alquiler },
        { idGastoOrigen: luz },
      ]).expect(201);
      expect(otraVez.body.copiados).toEqual([]);
      expect((otraVez.body.yaCopiados as Fila[]).map((g) => g.idGasto)).toEqual(
        [copiaAlquiler.idGasto, copiaLuz.idGasto],
      );
      expect(await gastosDe(a)).toBe(antes);

      // La copia con esRecurrente false no sigue al mes siguiente; la del alquiler sí.
      const enero = await recurrentes(a, '2027-01-05');
      expect(enero.body.map((g: Fila) => g.idGasto)).toEqual([
        copiaAlquiler.idGasto,
      ]);
    });

    it('anular la copia deja copiar de nuevo', async () => {
      const lista = await recurrentes(a);
      const copiaLuz = lista.body[0].copia.idGasto as number;
      await anular(a, copiaLuz).expect(201);
      const res = await copiar(a, '2026-12-16', [
        { idGastoOrigen: luz, monto: '240' },
      ]).expect(201);
      expect(res.body.copiados[0]).toMatchObject({
        idGastoOrigen: luz,
        bruto: '240.00',
      });
    });

    it('un origen que no es del mes anterior, no recurrente, anulado, repetido o de otro negocio → 400/404', async () => {
      await copiar(a, '2026-12-02', [{ idGastoOrigen: unaVez }]).expect(400);
      const res = await copiar(a, '2027-01-05', [
        { idGastoOrigen: alquiler },
      ]).expect(400);
      expect(res.body.message).toBeTruthy();
      await copiar(a, '2026-11-30', [{ idGastoOrigen: alquiler }]).expect(400);
      await copiar(a, '2026-12-02', [
        { idGastoOrigen: luz },
        { idGastoOrigen: luz },
      ]).expect(400);
      await copiar(b, '2026-12-02', [{ idGastoOrigen: alquiler }]).expect(404);
    });

    it('la cadena: octubre → noviembre → diciembre', async () => {
      const octubre = await gastar(a, {
        fecha: '2026-10-20',
        descripcion: 'Agua',
        monto: '50',
        esRecurrente: true,
      }).expect(201);
      const noviembre = await copiar(a, '2026-11-20', [
        { idGastoOrigen: octubre.body.idGasto },
      ]).expect(201);
      const idNoviembre = noviembre.body.copiados[0].idGasto as number;
      expect(
        (await recurrentes(a)).body.some(
          (g: Fila) => g.idGasto === idNoviembre,
        ),
      ).toBe(true);
      const diciembre = await copiar(a, '2026-12-20', [
        { idGastoOrigen: idNoviembre },
      ]).expect(201);
      expect(diciembre.body.copiados[0]).toMatchObject({
        idGastoOrigen: idNoviembre,
        bruto: '50.00',
      });
    });

    it('una categoría desactivada → 400 con su nombre; un régimen que no factura copia sin factura', async () => {
      const { n: c } = await preparar('Tienda C2');
      const [{ id_categoria_gasto: otra, nombre }] = await ds.query<
        { id_categoria_gasto: number; nombre: string }[]
      >(
        `SELECT id_categoria_gasto, nombre FROM categoria_gasto WHERE id_negocio = $1
          ORDER BY id_categoria_gasto DESC LIMIT 1`,
        [c.idNegocio],
      );
      const conFactura = await gastar(c, {
        fecha: '2026-11-05',
        conFactura: true,
        esRecurrente: true,
      }).expect(201);
      const deOtra = await gastar(c, {
        fecha: '2026-11-06',
        idCategoriaGasto: otra,
        esRecurrente: true,
      }).expect(201);
      await ds.query(
        'UPDATE categoria_gasto SET id_estado = 0 WHERE id_categoria_gasto = $1',
        [otra],
      );
      const res = await copiar(c, '2026-12-05', [
        { idGastoOrigen: deOtra.body.idGasto },
      ]).expect(400);
      expect(res.body.message).toContain(`«${nombre}»`);
      await http()
        .post('/api/negocio/regimen')
        .set(como(tk(c)))
        .send({ regimen: 'SIMPLIFICADO', fechaDesde: '2026-12-01' })
        .expect(201);
      const copia = await copiar(c, '2026-12-05', [
        { idGastoOrigen: conFactura.body.idGasto },
      ]).expect(201);
      expect(copia.body.copiados[0]).toMatchObject({
        regimen: { codigo: 'SIMPLIFICADO' },
        conFactura: false,
        iva: '0.00',
        neto: '100.00',
      });
    });

    it('dos copias a la vez del mismo origen: una sola copia', async () => {
      const origen = await gastar(a, {
        fecha: '2026-11-20',
        descripcion: 'Vigilancia',
        monto: '300',
        esRecurrente: true,
      }).expect(201);
      const idOrigen = origen.body.idGasto as number;
      // Con el periodo de diciembre ya creado, la segunda copia no espera en su creación (que la
      // pondría en fila igual) sino en el FOR UPDATE del origen, que es lo que se prueba.
      await gastar(a, { fecha: '2026-12-10' }).expect(201);
      const servicio = app.get(GastoService);
      const contexto = app.get(RequestContextService);
      const sesion = { idUsuario: a.idUsuario, idNegocio: a.idNegocio };
      const copiarDirecto = () =>
        contexto.ejecutarConContexto(sesion, () =>
          servicio.copiarRecurrentes({
            fecha: '2026-12-10',
            gastos: [{ idGastoOrigen: idOrigen }],
          }),
        );
      // Una transacción aparte retiene el origen: las dos copias esperan en su FOR UPDATE.
      const retiene = ds.createQueryRunner();
      await retiene.connect();
      await retiene.startTransaction();
      let resultados: Awaited<ReturnType<typeof copiarDirecto>>[];
      try {
        await retiene.query(
          'SELECT 1 FROM gasto WHERE id_gasto = $1 FOR UPDATE',
          [idOrigen],
        );
        const ambas = Promise.all([copiarDirecto(), copiarDirecto()]);
        let esperando = 0;
        for (let i = 0; i < 50 && esperando < 2; i++) {
          const [{ n }] = await ds.query<{ n: string }[]>(
            `SELECT count(*) AS n FROM pg_stat_activity
              WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          esperando = Number(n);
          if (esperando < 2)
            await new Promise((listo) => setTimeout(listo, 100));
        }
        expect(esperando).toBe(2);
        await retiene.rollbackTransaction();
        resultados = await ambas;
      } finally {
        if (retiene.isTransactionActive) await retiene.rollbackTransaction();
        await retiene.release();
      }
      const ids = resultados.flatMap((r) => [
        ...r.copiados.map((g) => g.idGasto),
        ...r.yaCopiados.map((g) => g.idGasto),
      ]);
      expect(new Set(ids).size).toBe(1);
      expect(resultados.map((r) => r.copiados.length).sort()).toEqual([0, 1]);
      expect(
        await contar(
          'SELECT count(*) AS n FROM gasto WHERE id_gasto_origen = $1',
          [idOrigen],
        ),
      ).toBe(1);
    });
  });

  describe('lecturas y permisos', () => {
    let l: NegocioNucleo;

    beforeAll(async () => {
      l = (await preparar('Tienda L')).n;
      await gastar(l, {
        fecha: '2026-12-01',
        monto: '100',
        conFactura: true,
      }).expect(201);
      await gastar(l, {
        fecha: '2026-12-10',
        monto: '45.50',
        esRecurrente: true,
      }).expect(201);
      const anulado = await gastar(l, {
        fecha: '2026-12-11',
        monto: '20',
      }).expect(201);
      await anular(l, anulado.body.idGasto).expect(201);
      await gastar(l, { fecha: '2026-11-30', monto: '10' }).expect(201);
    });

    const listar = (consulta: string) =>
      http()
        .get(`/api/gastos${consulta}`)
        .set(como(tk(l)))
        .expect(200);

    it('por defecto el mes en curso sin anulados, con el resumen de todo el filtro', async () => {
      const res = await listar('');
      expect(res.body.items.map((g: Fila) => g.fecha)).toEqual([
        '2026-12-10',
        '2026-12-01',
      ]);
      expect(res.body.resumen).toEqual({
        cantidad: 2,
        totalBruto: '145.50',
        totalIva: '13.00',
        totalNeto: '132.50',
      });
      const conAnulados = await listar('?incluirAnulados=true');
      expect(conAnulados.body.total).toBe(3);
      expect(conAnulados.body.resumen.cantidad).toBe(2);
    });

    it('filtros: fechas, factura y recurrentes', async () => {
      expect((await listar('?desde=2026-11-01')).body.total).toBe(3);
      const conFactura = await listar('?conFactura=true');
      expect(conFactura.body.items.map((g: Fila) => g.bruto)).toEqual([
        '100.00',
      ]);
      const soloRecurrentes = await listar('?soloRecurrentes=true');
      expect(soloRecurrentes.body.items.map((g: Fila) => g.bruto)).toEqual([
        '45.50',
      ]);
      const porCategoria = await listar(
        `?idCategoriaGasto=${l.idCategoriaGasto}`,
      );
      expect(porCategoria.body.total).toBe(2);
    });

    it('el Empleado (sin gastos) → 403', async () => {
      await http().get('/api/gastos').set(como(tokenEmpleadoA)).expect(403);
      await gastar(a, {}, tokenEmpleadoA).expect(403);
      await http()
        .get('/api/gastos/recurrentes')
        .set(como(tokenEmpleadoA))
        .expect(403);
    });

    it('un mes cerrado: no se registra ni se anula en él', async () => {
      const noviembre = await listar('?desde=2026-11-01&hasta=2026-11-30');
      const idNoviembre = noviembre.body.items[0].idGasto as number;
      await ds.query(
        `UPDATE periodo SET estado = 'CERRADO', fecha_cierre = now()
          WHERE id_negocio = $1 AND anio = 2026 AND mes = 11`,
        [l.idNegocio],
      );
      const res = await anular(l, idNoviembre).expect(400);
      expect(res.body.message).toContain('está cerrado');
      await gastar(l, { fecha: '2026-11-29' }).expect(400);
    });
  });

  describe('aislamiento A/B', () => {
    it('B no lista, no obtiene ni anula un gasto de A (404)', async () => {
      const deA = await gastar(a, { fecha: '2026-12-18' }).expect(201);
      const id = deA.body.idGasto as number;
      await http()
        .get(`/api/gastos/${id}`)
        .set(como(tk(b)))
        .expect(404);
      await anular(b, id).expect(404);
      const lista = await http()
        .get('/api/gastos?desde=2026-10-01&incluirAnulados=true')
        .set(como(tk(b)))
        .expect(200);
      expect(lista.body.items.some((g: Fila) => g.idGasto === id)).toBe(false);
      const recurrentesB = await recurrentes(b);
      expect(recurrentesB.body).toEqual([]);
    });
  });
});
