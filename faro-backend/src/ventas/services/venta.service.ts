import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager, In, SelectQueryBuilder } from 'typeorm';
import { MedioPago } from '@common/constants/documentos.constants';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { anularRegistro } from '@common/utils/anulacion.util';
import { validateDateRange } from '@common/utils/date.utils';
import { comoRepetido, esViolacionDe } from '@common/utils/envio-repetido.util';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import {
  aCantidad,
  aCosto,
  aMonto,
  datosDePagina,
} from '@catalogo/utils/numeros';
import { AsientoService } from '@contabilidad/services/asiento.service';
import { tasasDelDocumento } from '@contabilidad/utils/impuestos';
import { InventarioService } from '@inventario/services/inventario.service';
import { errorDeCantidad } from '@inventario/utils/ajustes';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { RegimenTributario } from '@plataforma/entities/regimen-tributario.entity';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { CorrelativoService } from '@plataforma/services/correlativo.service';
import { PeriodoService } from '@plataforma/services/periodo.service';
import { RegimenService } from '@plataforma/services/regimen.service';
import { SucursalService } from '@plataforma/services/sucursal.service';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { nombreCompleto } from '@seguridad/utils/nombre-completo';
import {
  conUsuarioAnulacion,
  UsuarioAnulacion,
} from '@seguridad/utils/usuario-anulacion';
import { TipoVenta } from '../constants/ventas.constants';
import {
  ComprobanteDto,
  CrearVentaPosDto,
  CrearVentaResumidaDto,
  FiltroVentasDto,
  PaginaVentasDto,
  VentaDto,
  VentaResumenDto,
} from '../dto/venta.dto';
import { VentaDetalle } from '../entities/venta-detalle.entity';
import { Venta } from '../entities/venta.entity';
import {
  armarVenta,
  construidoDeVenta,
  LineaVentaEntrada,
  lineaDePos,
  lineaResumida,
} from '../utils/venta';

/** El índice que hace única la clave de envío por negocio (D5). */
const RESTRICCION_CLAVE = 'uq_venta_clave_envio';

/** Lo que las dos formas de vender le pasan al núcleo común. */
interface VentaARegistrar {
  tipo: TipoVenta;
  fecha: string;
  /** El vendedor. */
  idUsuario: number;
  /** Elegido en la resumida: activo y del negocio, o 404. */
  vendedorElegido?: boolean;
  medioPago: MedioPago;
  claveEnvio: string | null;
  /** Sin `importe` (POS), el precio sale del catálogo (decisión 206). */
  lineas: readonly {
    idProducto: number;
    cantidad: Decimal;
    importe?: Decimal;
  }[];
}

/**
 * Ventas del POS y resumidas (spec §4.6 y §5; decisiones 15, 55, 56, 119, 170, 172, 173, 191, 192,
 * 194, 200 y 206 a 209). Sigue el molde de los ajustes (D8): registrar y anular en una transacción
 * y en el orden de §9. Lo propio son los **envíos con clave** (decisión 119): un reenvío devuelve
 * la venta guardada, marcada para que el controlador responda 200.
 */
@Injectable()
export class VentaService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly periodos: PeriodoService,
    private readonly regimenes: RegimenService,
    private readonly sucursales: SucursalService,
    private readonly correlativos: CorrelativoService,
    private readonly inventario: InventarioService,
    private readonly asientos: AsientoService,
    private readonly bitacora: BitacoraService,
  ) {}

  /** Venta del POS: hoy, el vendedor de la sesión y el precio del catálogo. Responde el comprobante. */
  async registrarPos(dto: CrearVentaPosDto): Promise<ComprobanteDto> {
    const { idVenta, repetido } = await this.conClave(
      dto.claveEnvio,
      'POS',
      () =>
        this.dataSource.transaction((manager) =>
          this.registrar(manager, {
            tipo: 'POS',
            fecha: this.reloj.hoy(),
            idUsuario: this.idUsuarioDeLaSesion(),
            medioPago: dto.medioPago,
            claveEnvio: dto.claveEnvio,
            lineas: dto.lineas.map((l) => ({
              idProducto: l.idProducto,
              cantidad: new Decimal(l.cantidad),
            })),
          }),
        ),
    );
    const comprobante = await this.comprobante(idVenta);
    return repetido ? comoRepetido(comprobante) : comprobante;
  }

  /** Venta manual resumida: fecha y vendedor elegidos, cantidad e importe por producto. */
  async registrarResumida(dto: CrearVentaResumidaDto): Promise<VentaDto> {
    const { idVenta, repetido } = await this.conClave(
      dto.claveEnvio ?? null,
      'RESUMEN',
      () =>
        this.dataSource.transaction((manager) =>
          this.registrar(manager, {
            tipo: 'RESUMEN',
            fecha: dto.fecha,
            idUsuario: dto.idUsuario ?? this.idUsuarioDeLaSesion(),
            vendedorElegido: dto.idUsuario !== undefined,
            medioPago: dto.medioPago,
            claveEnvio: dto.claveEnvio ?? null,
            lineas: dto.lineas.map((l) => ({
              idProducto: l.idProducto,
              cantidad: new Decimal(l.cantidad),
              importe: new Decimal(l.importe),
            })),
          }),
        ),
    );
    const venta = await this.obtener(idVenta);
    return repetido ? comoRepetido(venta) : venta;
  }

  /**
   * Envío con clave (decisión 119 con la 208 y la 209):
   * 1. **antes de validar nada**, la venta del negocio con esa clave: si la registró el mismo
   *    usuario y es del mismo tipo, es un reenvío y se devuelve; si no, 400;
   * 2. si no existe, se registra;
   * 3. si el registro falla y la clave ya está guardada, otro envío con la misma clave terminó
   *    primero (lo frena `uq_venta_clave_envio`, o el stock que ese envío ya vendió): su
   *    transacción revirtió entera y se devuelve la venta guardada, con la misma regla del paso 1.
   */
  private async conClave(
    claveEnvio: string | null,
    tipo: TipoVenta,
    registrar: () => Promise<number>,
  ): Promise<{ idVenta: number; repetido: boolean }> {
    if (claveEnvio === null) {
      return { idVenta: await registrar(), repetido: false };
    }
    const previa = await this.ventaDeLaClave(claveEnvio, tipo);
    if (previa !== null) return { idVenta: previa, repetido: true };
    try {
      return { idVenta: await registrar(), repetido: false };
    } catch (error) {
      const guardada = await this.ventaDeLaClave(claveEnvio, tipo);
      if (guardada !== null) return { idVenta: guardada, repetido: true };
      if (esViolacionDe(error, RESTRICCION_CLAVE)) {
        throw new Error(
          `La clave de envío chocó con ${RESTRICCION_CLAVE} y no se encontró su venta.`,
        );
      }
      throw error;
    }
  }

  /** La venta de la clave, si es un reenvío del mismo usuario y tipo; 400 si es de otra venta. */
  private async ventaDeLaClave(
    claveEnvio: string,
    tipo: TipoVenta,
  ): Promise<number | null> {
    const venta = await this.negocios
      .para(Venta)
      .findOne({ where: { claveEnvio } });
    if (!venta) return null;
    if (
      venta.tipo !== tipo ||
      venta.usuarioRegistro !== this.idUsuarioDeLaSesion()
    ) {
      throw new BadRequestException(
        'La clave de envío ya se usó en otra venta.',
      );
    }
    return venta.idVenta;
  }

  /**
   * El núcleo de las dos formas (§9 y el molde de D8): periodo y régimen de la fecha, existencias,
   * el costo de cada línea antes de insertarla (decisión 200), el desglose, cabecera y líneas, el
   * kardex y **un** asiento con la venta y su costo (decisión 170).
   */
  private async registrar(
    manager: EntityManager,
    pedido: VentaARegistrar,
  ): Promise<number> {
    const ids = pedido.lineas.map((l) => l.idProducto);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Un producto va una sola vez en la venta.');
    }

    // Pasos 0 y 1: negocio y periodo FOR SHARE; el régimen de la fecha (decisiones 15 y 190).
    await this.periodos.asegurarAbierto(manager, pedido.fecha);
    const { regimen } = await this.regimenes.vigenteEn(pedido.fecha, manager);
    if (pedido.vendedorElegido) {
      await this.negocios
        .para(Usuario, manager)
        .requireActiveEntity({ idUsuario: pedido.idUsuario }, 'el vendedor');
    }

    // Paso 2: existencias FOR UPDATE, productos FOR SHARE, regla de orden.
    const { idSucursal } = await this.sucursales.principal(manager);
    const bloqueadas = await this.inventario.bloquearExistencias(manager, {
      idSucursal,
      idProductos: ids,
      fecha: pedido.fecha,
    });
    const productos = await this.negocios
      .para(Producto, manager)
      .find({ where: { idProducto: In(ids) } });
    const productoDe = new Map(productos.map((p) => [p.idProducto, p]));

    // Las líneas con su bruto y su costo (400 sin stock suficiente, spec §4.6).
    const entradas: LineaVentaEntrada[] = [];
    for (const l of pedido.lineas) {
      const producto = productoDe.get(l.idProducto)!;
      if (!l.cantidad.gt(0)) {
        throw new BadRequestException(
          `La cantidad de «${producto.nombre}» debe ser mayor que 0.`,
        );
      }
      const error = errorDeCantidad(producto, l.cantidad);
      if (error) throw new BadRequestException(error);
      const precio =
        l.importe === undefined
          ? lineaDePos(l.cantidad, producto.precioVenta)
          : lineaResumida(l.cantidad, l.importe);
      const { valor: costo } = await this.inventario.valuarSalida(
        manager,
        bloqueadas,
        { idProducto: l.idProducto, cantidad: l.cantidad },
      );
      entradas.push({
        idProducto: l.idProducto,
        cantidad: l.cantidad,
        ...precio,
        costo,
      });
    }
    // El desglose: IVA e IT del total por mayor resto (decisiones 172, 173 y 192).
    const armada = armarVenta(entradas, tasasDelDocumento('VENTA', regimen!));

    // Paso 3: correlativo, cabecera y líneas.
    const numero = await this.correlativos.siguiente(manager, 'VENTA');
    const cabeceras = manager.getRepository(Venta);
    const venta = await cabeceras.save(
      cabeceras.create({
        idSucursal,
        numero,
        fecha: pedido.fecha,
        tipo: pedido.tipo,
        idUsuario: pedido.idUsuario,
        idRegimen: regimen!.idRegimen,
        medioPago: pedido.medioPago,
        claveEnvio: pedido.claveEnvio,
        totalBruto: armada.totalBruto,
        totalDescuento: armada.totalDescuento,
        totalIva: armada.totalIva,
        totalIt: armada.totalIt,
        totalNeto: armada.totalNeto,
        totalCosto: armada.totalCosto,
      }),
    );
    const detalles = manager.getRepository(VentaDetalle);
    const guardadas = await detalles.save(
      armada.lineas.map((l) =>
        detalles.create({ idVenta: venta.idVenta, ...l }),
      ),
    );

    // Paso 4: la salida comprueba el costo que ya está en su línea (en PEPS, una fila por lote).
    for (const linea of guardadas) {
      await this.inventario.registrarSalida(manager, bloqueadas, {
        idProducto: linea.idProducto,
        cantidad: linea.cantidad,
        valorEsperado: linea.costo,
        origen: { tipo: 'VENTA_DETALLE', id: linea.idVentaDetalle },
      });
    }

    // Paso 5: un asiento con la venta y su costo (sin asiento si vale cero, decisión 191).
    await this.asientos.registrar(manager, {
      origen: { tipo: 'VENTA', id: venta.idVenta },
      fecha: pedido.fecha,
      construido: construidoDeVenta({
        numero,
        medioPago: pedido.medioPago,
        ...armada,
      }),
    });
    return venta.idVenta;
  }

  /**
   * Anula una venta con el molde de D8: repone el stock (en PEPS, los lotes exactos) y revierte el
   * asiento con la fecha de la decisión 55. Una salida siempre se puede anular (decisión 56).
   */
  async anular(id: number, motivo: string): Promise<VentaDto> {
    const anulada = await this.dataSource.transaction(async (manager) => {
      const cabeceras = this.negocios.para(Venta, manager);
      const leida = await cabeceras.findOne({ where: { idVenta: id } });
      if (!leida) throw new NotFoundException('No se encontró la venta.');
      await this.periodos.asegurarAbierto(manager, leida.fecha);
      const venta = (await cabeceras.findOne({
        where: { idVenta: id },
        lock: { mode: 'pessimistic_write' },
      }))!;
      if (venta.anulado) {
        throw new BadRequestException('Ya se anuló la venta.');
      }
      const lineas = await this.negocios.para(VentaDetalle, manager).find({
        where: { idVenta: id },
        order: { idVentaDetalle: 'ASC' },
      });
      const bloqueadas = await this.inventario.bloquearParaAnular(manager, {
        idSucursal: venta.idSucursal,
        idProductos: lineas.map((l) => l.idProducto),
        fechaOriginal: venta.fecha,
      });
      for (const linea of lineas) {
        await this.inventario.revertirMovimientos(manager, bloqueadas, {
          tipo: 'VENTA_DETALLE',
          id: linea.idVentaDetalle,
        });
      }
      await anularRegistro(manager, venta, motivo, 'la venta');

      const origen = { tipo: 'VENTA' as const, id };
      const asiento = await this.asientos.delDocumento(manager, origen);
      if (asiento) {
        await this.asientos.revertir(manager, {
          idAsiento: asiento.idAsiento,
          fecha: bloqueadas.fecha,
        });
      } else if (construidoDeVenta({ ...venta, lineas }).lineas.length > 0) {
        // Decisión 191: un `null` solo vale para una venta de valor cero.
        throw new Error(
          `La venta ${venta.numero} tiene valor y no tiene asiento automático.`,
        );
      }
      return { numero: venta.numero, fecha: bloqueadas.fecha };
    });
    await this.bitacora.registrar(EVENTOS_BITACORA.ANULACION_DOCUMENTO, {
      documento: 'VENTA',
      id,
      numero: anulada.numero,
      fecha: anulada.fecha,
    });
    return this.obtener(id);
  }

  /**
   * Listado del día, del mes o por empleado (spec §4.6): por defecto, hoy. El `resumen` suma todo
   * el filtro sin las anuladas, aunque `incluirAnulados` las muestre.
   */
  async listar(filtro: FiltroVentasDto): Promise<PaginaVentasDto> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const hoy = this.reloj.hoy();
    const desde = filtro.desde ?? hoy;
    const hasta = filtro.hasta ?? hoy;
    validateDateRange(desde, hasta, 'desde', 'hasta');
    const filtrar = (consulta: SelectQueryBuilder<Venta>) => {
      consulta.andWhere('v.fecha BETWEEN :desde AND :hasta', { desde, hasta });
      if (filtro.idUsuario !== undefined) {
        consulta.andWhere('v.idUsuario = :idUsuario', {
          idUsuario: filtro.idUsuario,
        });
      }
      if (filtro.tipo)
        consulta.andWhere('v.tipo = :tipo', { tipo: filtro.tipo });
      return consulta;
    };

    const consulta = filtrar(
      this.negocios
        .para(Venta)
        .createQueryBuilder('v')
        .innerJoinAndSelect('v.usuario', 'u')
        .innerJoinAndSelect('u.persona', 'pe')
        .innerJoinAndSelect('v.regimen', 'r'),
    );
    if (!filtro.incluirAnulados) consulta.andWhere('v.anulado = false');
    const [ventas, total] = await consulta
      .orderBy('v.fecha', 'DESC')
      .addOrderBy('v.numero', 'DESC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();

    const suma = await filtrar(
      this.negocios.para(Venta).createQueryBuilder('v'),
    )
      .andWhere('v.anulado = false')
      .select('count(*)', 'cantidad')
      .addSelect('coalesce(sum(v.total_bruto), 0)', 'totalBruto')
      .addSelect('coalesce(sum(v.total_neto), 0)', 'totalNeto')
      .getRawOne<{ cantidad: string; totalBruto: string; totalNeto: string }>();

    const lineas =
      ventas.length === 0
        ? []
        : await this.negocios.para(VentaDetalle).find({
            where: { idVenta: In(ventas.map((v) => v.idVenta)) },
          });
    const usuarios = await conUsuarioAnulacion(this.negocios, ventas);
    return {
      items: ventas.map((v) =>
        this.resumen(
          v,
          lineas.filter((l) => l.idVenta === v.idVenta).length,
          usuarios,
        ),
      ),
      total,
      pagina,
      tamano,
      resumen: {
        cantidad: Number(suma?.cantidad ?? 0),
        totalBruto: aMonto(new Decimal(suma?.totalBruto ?? 0)),
        totalNeto: aMonto(new Decimal(suma?.totalNeto ?? 0)),
      },
    };
  }

  /** La venta con sus líneas; 404 si no es del negocio. */
  async obtener(id: number): Promise<VentaDto> {
    const venta = await this.ventaConVendedor(id);
    const lineas = await this.lineasDe(id);
    const usuarios = await conUsuarioAnulacion(this.negocios, [venta]);
    return {
      ...this.resumen(venta, lineas.length, usuarios),
      fechaRegistro: venta.fechaRegistro.toISOString(),
      lineas: lineas.map((l) => ({
        idVentaDetalle: l.idVentaDetalle,
        idProducto: l.idProducto,
        codigo: l.producto!.codigo,
        nombre: l.producto!.nombre,
        cantidad: aCantidad(l.cantidad),
        precioUnitario: aCosto(l.precioUnitario),
        bruto: aMonto(l.bruto),
        descuento: aMonto(l.descuento),
        iva: aMonto(l.iva),
        it: aMonto(l.it),
        neto: aMonto(l.neto),
        costo: aMonto(l.costo),
      })),
    };
  }

  /**
   * El comprobante interno de una venta del POS (spec §4.6), para imprimir o reimprimir: el negocio,
   * la venta y sus líneas, sin costos. 404 si no es del negocio o no es del POS.
   */
  async comprobante(id: number): Promise<ComprobanteDto> {
    const venta = await this.ventaConVendedor(id);
    if (venta.tipo !== 'POS') {
      throw new NotFoundException('No se encontró la venta.');
    }
    const negocio = await this.dataSource
      .getRepository(Negocio)
      .findOneByOrFail({ idNegocio: idNegocioDelContexto(this.contexto) });
    const lineas = await this.lineasDe(id);
    return {
      negocio: { nombre: negocio.nombre, nit: negocio.nit },
      idVenta: venta.idVenta,
      numero: venta.numero,
      fecha: venta.fecha,
      horaRegistro: venta.fechaRegistro.toISOString(),
      cajero: this.vendedor(venta),
      medioPago: venta.medioPago,
      lineas: lineas.map((l) => ({
        idProducto: l.idProducto,
        codigo: l.producto!.codigo,
        nombre: l.producto!.nombre,
        cantidad: aCantidad(l.cantidad),
        precioUnitario: aCosto(l.precioUnitario),
        importe: aMonto(l.bruto),
      })),
      total: aMonto(venta.totalBruto.minus(venta.totalDescuento)),
      anulado: venta.anulado,
    };
  }

  private async ventaConVendedor(id: number): Promise<Venta> {
    const venta = await this.negocios.para(Venta).findOne({
      where: { idVenta: id },
      relations: { usuario: { persona: true }, regimen: true },
    });
    if (!venta) throw new NotFoundException('No se encontró la venta.');
    return venta;
  }

  private lineasDe(id: number): Promise<VentaDetalle[]> {
    return this.negocios.para(VentaDetalle).find({
      where: { idVenta: id },
      relations: { producto: true },
      order: { idVentaDetalle: 'ASC' },
    });
  }

  private idUsuarioDeLaSesion(): number {
    const idUsuario = this.contexto.obtenerIdUsuario();
    if (idUsuario === undefined) {
      throw new Error('Una venta necesita el usuario de la sesión.');
    }
    return idUsuario;
  }

  private vendedor(venta: Venta): { idUsuario: number; nombre: string } {
    return {
      idUsuario: venta.idUsuario,
      nombre: nombreCompleto(venta.usuario!.persona!),
    };
  }

  private resumen(
    venta: Venta,
    cantidadLineas: number,
    usuarios: ReadonlyMap<number, UsuarioAnulacion>,
  ): VentaResumenDto {
    const regimen = venta.regimen as RegimenTributario;
    return {
      idVenta: venta.idVenta,
      numero: venta.numero,
      fecha: venta.fecha,
      tipo: venta.tipo,
      vendedor: this.vendedor(venta),
      regimen: {
        idRegimen: regimen.idRegimen,
        codigo: regimen.codigo,
        nombre: regimen.nombre,
      },
      medioPago: venta.medioPago,
      cantidadLineas,
      totalBruto: aMonto(venta.totalBruto),
      totalDescuento: aMonto(venta.totalDescuento),
      totalIva: aMonto(venta.totalIva),
      totalIt: aMonto(venta.totalIt),
      totalNeto: aMonto(venta.totalNeto),
      totalCosto: aMonto(venta.totalCosto),
      anulado: venta.anulado,
      motivoAnulacion: venta.motivoAnulacion ?? null,
      usuarioAnulacion:
        venta.usuarioAnulacion !== null
          ? (usuarios.get(venta.usuarioAnulacion) ?? null)
          : null,
    };
  }
}
