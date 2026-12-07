import { INestApplicationContext } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RelojFijo } from '@common/reloj/reloj-fijo';
import { RequestContextService } from '@common/services/request-context.service';
import { sumarMeses } from '@analisis/utils/serie-mensual';
import { EstadoResultadosService } from '@analisis/services/estado-resultados.service';
import { CierreService } from '@cierre/services/cierre.service';
import { LineaService } from '@catalogo/services/linea.service';
import { ProductoService } from '@catalogo/services/producto.service';
import { ProveedorService } from '@catalogo/services/proveedor.service';
import { CompraService } from '@compras/services/compra.service';
import { GastoService } from '@gastos/services/gasto.service';
import { AjusteInventarioService } from '@inventario/services/ajuste-inventario.service';
import { RegimenService } from '@plataforma/services/regimen.service';
import { RegistroService } from '@plataforma/services/registro.service';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { ROL_EMPLEADO } from '@seguridad/permiso/constants/catalogo';
import { RolUsuario } from '@seguridad/permiso/entities/rol-usuario.entity';
import { UsuarioService } from '@seguridad/usuario/services/usuario.service';
import { ActorNegocio } from '@seguridad/usuario/types/actor-gestion';
import { VentaService } from '@ventas/services/venta.service';
import { sembrarAdminPlataforma } from '../admin-plataforma.seed';
import {
  GASTOS_DEMO,
  LINEAS_DEMO,
  MES_CAMBIO_DE_REGIMEN,
  NOMBRE_NEGOCIO_DEMO,
  PRODUCTOS_DEMO,
  USUARIO_CAJERO_DEMO,
  USUARIO_DUENO_DEMO,
} from './catalogo-demo';
import { AdminDemo } from './entorno-demo';
import { crearGenerador, SEMILLA_DEMO } from './generador';

export interface OpcionesDemo {
  /** El día en que «estamos»: el mes de `hoy` queda abierto y los 6 anteriores cerrados. */
  hoy: string;
  /** Clave del dueño `demo` y del cajero. */
  clave: string;
  admin: AdminDemo;
  /** Avisos de avance (el script los escribe en la consola). */
  avisar?: (texto: string) => void;
}

export interface MesDeLaDemo {
  mes: string;
  estado: 'CERRADO' | 'PRELIMINAR';
  ventaNeta: string;
  margenContribucion: string;
  gastoTotal: string;
  resultadoNegocio: string;
}

export interface ResumenDemo {
  idNegocio: number;
  inicio: string;
  meses: MesDeLaDemo[];
  documentos: {
    ventas: number;
    compras: number;
    gastos: number;
    ajustes: number;
  };
  admin: { resultado: 'creado' | 'existente'; dosFactores: boolean };
  /** Stock al final por código, para el resumen y las pruebas. */
  stock: Record<string, number>;
}

const MS_DIA = 24 * 60 * 60 * 1000;
const DIAS_ENTRE_COMPRAS = 7;
const DIAS_ENTRE_MERMAS = 9;
const VENTAS_POR_DIA = 3;

const sumarDias = (fecha: string, dias: number): string =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * MS_DIA)
    .toISOString()
    .slice(0, 10);

const diaDeLaSemana = (fecha: string): number =>
  new Date(`${fecha}T00:00:00Z`).getUTCDay();

/** Los días de `desde` a `hasta`, ambos incluidos. */
function diasDe(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

const dinero = (n: number): string => n.toFixed(2);

/**
 * Siembra la demostración (D17, decisión 60) **por los servicios reales**, en proceso y con un
 * `RelojFijo`: 7 meses en orden, día por día, y cierra cada mes terminado (el cierre comprueba el
 * cuadre: si termina, cuadra). Recibe `hoy` para que el script use el día real y el e2e uno fijo.
 * No escribe filas a mano salvo dos ajustes de la demo, anotados donde ocurren.
 */
export async function sembrarDemo(
  app: INestApplicationContext,
  reloj: RelojFijo,
  opciones: OpcionesDemo,
): Promise<ResumenDemo> {
  const avisar = opciones.avisar ?? (() => undefined);
  const dataSource = app.get(DataSource);
  if (await existeLaDemo(dataSource)) {
    throw new Error(
      `La demo ya existe (usuario «${USUARIO_DUENO_DEMO}»): el seed no la pisa. Para rehacerla borre faro_dev, corra migration:run y repita.`,
    );
  }

  const { hoy } = opciones;
  const mesActual = hoy.slice(0, 7);
  const inicio = `${sumarMeses(mesActual, -6)}-01`;
  const azar = crearGenerador(SEMILLA_DEMO);

  // --- El negocio y su dueño: el mismo registro del público, con la clave de la demo. ---
  reloj.fijar(hoy);
  const registro = await app.get(RegistroService).registrar(
    {
      negocio: {
        nombre: NOMBRE_NEGOCIO_DEMO,
        metodoValuacion: 'PPP',
        regimen: 'SIMPLIFICADO',
        fechaInicio: primerDiaDelMes(inicio),
      },
      dueno: {
        nombre: 'Dueño de la demo',
        usuario: USUARIO_DUENO_DEMO,
        clave: opciones.clave,
      },
    },
    { debeCambiarClave: false },
  );
  const idNegocio = registro.idNegocio;
  const dueno = await dataSource
    .getRepository(Usuario)
    .findOneByOrFail({ usuario: USUARIO_DUENO_DEMO });
  avisar(`Negocio «${NOMBRE_NEGOCIO_DEMO}» creado (desde ${inicio}).`);

  const contexto = app.get(RequestContextService);
  const como = <T>(idUsuario: number, fn: () => Promise<T>): Promise<T> =>
    contexto.ejecutarConContexto({ idUsuario, idNegocio, ip: '127.0.0.1' }, fn);
  const comoDueno = <T>(fn: () => Promise<T>) => como(dueno.idUsuario, fn);

  // --- El cajero, con el rol Empleado: el alta del dueño (UsuarioService). ---
  const rolEmpleado = await dataSource
    .getRepository(RolUsuario)
    .findOneByOrFail({ idNegocio, nombre: ROL_EMPLEADO });
  const editor: ActorNegocio = {
    tipo: 'NEGOCIO',
    idUsuario: dueno.idUsuario,
    idRolUsuario: dueno.idRolUsuario,
  };
  const cajero = await comoDueno(() =>
    app.get(UsuarioService).crear(
      {
        persona: { nombre: 'Carla', paterno: 'Cajera' },
        usuario: USUARIO_CAJERO_DEMO,
        claveTemporal: opciones.clave,
        idRolUsuario: rolEmpleado.idRolUsuario,
      },
      editor,
    ),
  );
  // Única escritura directa: el alta deja `debe_cambiar_clave`, y la demo entra sin pasar por ahí.
  await dataSource.query(
    'UPDATE usuario SET debe_cambiar_clave = false WHERE id_usuario = $1',
    [cajero.idUsuario],
  );

  // --- Catálogo y proveedor. ---
  reloj.fijar(inicio);
  const idLinea = new Map<string, number>();
  const idProducto = new Map<string, number>();
  const lineas = app.get(LineaService);
  const productos = app.get(ProductoService);
  await comoDueno(async () => {
    for (const nombre of LINEAS_DEMO) {
      idLinea.set(nombre, (await lineas.crear({ nombre })).idLinea);
    }
    for (const p of PRODUCTOS_DEMO) {
      const creado = await productos.crear({
        codigo: p.codigo,
        nombre: p.nombre,
        idLinea: idLinea.get(p.linea)!,
        unidad: p.unidad,
        precioVenta: p.precio,
        stockMinimo: String(p.stockMinimo),
      });
      idProducto.set(p.codigo, creado.idProducto);
    }
  });
  const proveedor = await comoDueno(() =>
    app.get(ProveedorService).crear({
      persona: { tipo: 'JURIDICA', nombre: 'Distribuidora Demo' },
    }),
  );

  const ventas = app.get(VentaService);
  const compras = app.get(CompraService);
  const gastos = app.get(GastoService);
  const ajustes = app.get(AjusteInventarioService);
  const cierre = app.get(CierreService);
  const regimenes = app.get(RegimenService);
  const documentos = { ventas: 0, compras: 0, gastos: 0, ajustes: 0 };
  const stock = new Map<string, number>(
    PRODUCTOS_DEMO.map((p) => [p.codigo, p.inicial]),
  );
  const categorias = await dataSource.query<
    { id_categoria_gasto: number; nombre: string }[]
  >(
    'SELECT id_categoria_gasto, nombre FROM categoria_gasto WHERE id_negocio = $1',
    [idNegocio],
  );
  const idCategoria = (nombre: string): number => {
    const fila = categorias.find((c) => c.nombre === nombre);
    if (!fila) throw new Error(`No existe la categoría de gasto «${nombre}».`);
    return fila.id_categoria_gasto;
  };

  const registrarGastosDelMes = async (fecha: string, primerMes: boolean) => {
    if (primerMes) {
      for (const g of GASTOS_DEMO) {
        if (g.categoria === 'Servicios básicos') continue;
        await gastos.registrar({
          fecha,
          idCategoriaGasto: idCategoria(g.categoria),
          descripcion: g.descripcion,
          monto: dinero(g.monto),
          conFactura: false,
          medioPago: 'BANCO',
          esRecurrente: true,
          claveEnvio: azar.uuid(),
        });
        documentos.gastos += 1;
      }
      return;
    }
    const origenes = await gastos.recurrentes({ fecha });
    const copia = await gastos.copiarRecurrentes({
      fecha,
      gastos: origenes.map((o) => ({
        idGastoOrigen: o.idGasto,
        // Los servicios cambian de un mes a otro; lo demás se copia igual.
        ...(o.categoria.nombre === 'Servicios básicos' && {
          monto: dinero(260 + azar.entero(0, 80)),
        }),
      })),
    });
    documentos.gastos += copia.copiados.length;
  };

  const registrarServicios = async (fecha: string) => {
    const g = GASTOS_DEMO.find((x) => x.categoria === 'Servicios básicos')!;
    await gastos.registrar({
      fecha,
      idCategoriaGasto: idCategoria(g.categoria),
      descripcion: g.descripcion,
      monto: dinero(g.monto),
      conFactura: false,
      medioPago: 'EFECTIVO',
      esRecurrente: true,
      claveEnvio: azar.uuid(),
    });
    documentos.gastos += 1;
  };

  const reponer = async (fecha: string) => {
    const lineasCompra = PRODUCTOS_DEMO.flatMap((p) => {
      if (!p.reposicion) return [];
      const actual = stock.get(p.codigo)!;
      if (actual > p.reposicion.umbral) return [];
      const cantidad = p.reposicion.objetivo - actual;
      if (cantidad <= 0) return [];
      stock.set(p.codigo, actual + cantidad);
      return [
        {
          idProducto: idProducto.get(p.codigo)!,
          cantidad: String(cantidad),
          importe: dinero(cantidad * Number(p.costo)),
        },
      ];
    });
    if (lineasCompra.length === 0) return;
    await compras.registrar({
      fecha,
      idProveedor: proveedor.idProveedor,
      conFactura: false,
      medioPago: 'BANCO',
      claveEnvio: azar.uuid(),
      lineas: lineasCompra,
    });
    documentos.compras += 1;
  };

  const mermar = async (fecha: string) => {
    const lineasMerma = PRODUCTOS_DEMO.flatMap((p) => {
      const cantidad = Math.min(p.merma, stock.get(p.codigo)!);
      if (cantidad <= 0) return [];
      stock.set(p.codigo, stock.get(p.codigo)! - cantidad);
      return [
        { idProducto: idProducto.get(p.codigo)!, cantidad: String(cantidad) },
      ];
    });
    if (lineasMerma.length === 0) return;
    await ajustes.registrar({
      tipo: 'MERMA',
      fecha,
      motivo: 'Producto vencido o dañado',
      lineas: lineasMerma,
    });
    documentos.ajustes += 1;
  };

  /** Las ventas POS del día, repartidas entre el dueño y el cajero. Devuelve la última. */
  const vender = async (fecha: string): Promise<number | null> => {
    const fin = diaDeLaSemana(fecha);
    const factor = fin === 0 || fin === 6 ? 1.3 : 1;
    const canastas: { idProducto: number; cantidad: string }[][] = Array.from(
      { length: VENTAS_POR_DIA },
      () => [],
    );
    let i = 0;
    for (const p of PRODUCTOS_DEMO) {
      if (p.ventasDia === 0) continue;
      const quiere = Math.round(
        p.ventasDia * factor * (0.75 + 0.5 * azar.siguiente()),
      );
      const cantidad = Math.min(quiere, stock.get(p.codigo)!);
      if (cantidad <= 0) continue;
      stock.set(p.codigo, stock.get(p.codigo)! - cantidad);
      canastas[i % VENTAS_POR_DIA].push({
        idProducto: idProducto.get(p.codigo)!,
        cantidad: String(cantidad),
      });
      i += 1;
    }
    let ultima: number | null = null;
    for (const [k, lineasVenta] of canastas.entries()) {
      if (lineasVenta.length === 0) continue;
      const quien = k % 2 === 0 ? dueno.idUsuario : cajero.idUsuario;
      const comprobante = await como(quien, () =>
        ventas.registrarPos({
          claveEnvio: azar.uuid(),
          medioPago: azar.siguiente() < 0.7 ? 'EFECTIVO' : 'BANCO',
          lineas: lineasVenta,
        }),
      );
      documentos.ventas += 1;
      ultima = comprobante.idVenta;
    }
    return ultima;
  };

  // --- Los días, en orden. ---
  const dias = diasDe(inicio, hoy);
  let ultimaVenta: number | null = null;
  for (const [indice, fecha] of dias.entries()) {
    reloj.fijar(fecha);
    const mes = fecha.slice(0, 7);
    const primerDiaDeMes = fecha.endsWith('-01');
    const primerMes = mes === inicio.slice(0, 7);
    const numeroDeMes = indiceDeMes(inicio, mes);

    await comoDueno(async () => {
      if (primerDiaDeMes && !primerMes) {
        const anterior = sumarMeses(mes, -1);
        await cierre.cerrar({ mes: anterior });
        avisar(`Mes ${anterior} cerrado.`);
        if (numeroDeMes === MES_CAMBIO_DE_REGIMEN) {
          await regimenes.cambiar({ regimen: 'GENERAL', fechaDesde: fecha });
          avisar(`Régimen General desde ${fecha}.`);
        }
      }
      if (primerDiaDeMes) {
        if (primerMes) {
          await ajustes.registrar({
            tipo: 'INICIAL',
            motivo: 'Inventario inicial',
            lineas: PRODUCTOS_DEMO.map((p) => ({
              idProducto: idProducto.get(p.codigo)!,
              cantidad: String(p.inicial),
              costoUnitario: p.costo,
            })),
          });
          documentos.ajustes += 1;
        }
        await registrarGastosDelMes(fecha, primerMes);
      }
      if (primerMes && fecha === sumarDias(inicio, 4)) {
        await registrarServicios(fecha);
      }
      if (indice > 0 && indice % DIAS_ENTRE_COMPRAS === 0) await reponer(fecha);
      if (indice > 0 && indice % DIAS_ENTRE_MERMAS === 4) await mermar(fecha);
    });
    ultimaVenta = (await vender(fecha)) ?? ultimaVenta;
  }

  // --- Las anulaciones del mes actual (el resto de la serie queda intacto). ---
  reloj.fijar(hoy);
  await comoDueno(async () => {
    const sinRotacion = PRODUCTOS_DEMO.find((p) => p.ventasDia === 0)!;
    // Un producto que nunca se vende: su compra no tiene salidas posteriores y se puede anular (PPP).
    const compra = await compras.registrar({
      fecha: hoy,
      idProveedor: proveedor.idProveedor,
      conFactura: false,
      medioPago: 'EFECTIVO',
      claveEnvio: azar.uuid(),
      lineas: [
        {
          idProducto: idProducto.get(sinRotacion.codigo)!,
          cantidad: '2',
          importe: dinero(2 * Number(sinRotacion.costo)),
        },
      ],
    });
    await compras.anular(compra.idCompra, 'Compra cargada por error');
    if (ultimaVenta !== null) {
      await ventas.anular(ultimaVenta, 'Cobro duplicado en caja');
    }
  });

  // --- El admin de plataforma: sin 2FA configurada (se enrola en vivo en la defensa). ---
  const admin = await sembrarAdminPlataforma(dataSource, {
    usuario: opciones.admin.usuario,
    clave: opciones.admin.clave,
    nombre: opciones.admin.nombre,
    debeCambiarClave: false,
  });
  const filaAdmin = await dataSource
    .getRepository(Usuario)
    .findOneByOrFail({ usuario: opciones.admin.usuario });

  // --- El resumen mes por mes. ---
  const estados = app.get(EstadoResultadosService);
  const meses: MesDeLaDemo[] = [];
  for (
    let mes = inicio.slice(0, 7);
    mes <= mesActual;
    mes = sumarMeses(mes, 1)
  ) {
    const e = await comoDueno(() => estados.consultar({ mes }));
    meses.push({
      mes,
      estado: e.estado,
      ventaNeta: e.totales.ventaNeta,
      margenContribucion: e.totales.margenContribucion,
      gastoTotal: e.totales.gastoTotal,
      resultadoNegocio: e.totales.resultadoNegocio,
    });
  }

  return {
    idNegocio,
    inicio,
    meses,
    documentos,
    admin: { resultado: admin, dosFactores: filaAdmin.totpActivo },
    stock: Object.fromEntries(stock),
  };
}

/** Posición de `mes` dentro de la serie (el primer mes es 0). */
function indiceDeMes(inicio: string, mes: string): number {
  let n = 0;
  for (let m = inicio.slice(0, 7); m < mes; m = sumarMeses(m, 1)) n += 1;
  return n;
}

async function existeLaDemo(dataSource: DataSource): Promise<boolean> {
  const usuario = await dataSource
    .getRepository(Usuario)
    .createQueryBuilder('u')
    .where('lower(u.usuario) = lower(:u)', { u: USUARIO_DUENO_DEMO })
    .getExists();
  if (usuario) return true;
  return dataSource
    .getRepository(Negocio)
    .createQueryBuilder('n')
    .where('n.nombre = :nombre', { nombre: NOMBRE_NEGOCIO_DEMO })
    .getExists();
}
