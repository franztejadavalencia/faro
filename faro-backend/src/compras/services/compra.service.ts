import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, In } from 'typeorm';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { anularRegistro } from '@common/utils/anulacion.util';
import { validateDateRange } from '@common/utils/date.utils';
import {
  exigirReenvio,
  registrarConClave,
} from '@common/utils/envio-con-clave';
import { comoRepetido } from '@common/utils/envio-repetido.util';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import { Proveedor } from '@catalogo/entities/proveedor.entity';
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
import { RegimenTributario } from '@plataforma/entities/regimen-tributario.entity';
import { CorrelativoService } from '@plataforma/services/correlativo.service';
import { PeriodoService } from '@plataforma/services/periodo.service';
import { RegimenService } from '@plataforma/services/regimen.service';
import { SucursalService } from '@plataforma/services/sucursal.service';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { nombreCompleto } from '@seguridad/utils/nombre-completo';
import {
  conUsuarioAnulacion,
  UsuarioAnulacion,
} from '@seguridad/utils/usuario-anulacion';
import {
  CompraDto,
  CompraResumenDto,
  CrearCompraDto,
  FiltroComprasDto,
} from '../dto/compra.dto';
import { CompraDetalle } from '../entities/compra-detalle.entity';
import { Compra } from '../entities/compra.entity';
import { armarCompra, construidoDeCompra } from '../utils/compra';

/**
 * Compras (spec §4.5 y §5.1; decisiones 15, 56, 177, 191 y 194 a 205). Sigue el molde de los
 * ajustes (D8): registrar y anular en una transacción y en el orden de §9.
 */
@Injectable()
export class CompraService {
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

  /**
   * Registra una compra: cabecera, líneas, kardex (y lotes en PEPS) y asiento. Con `claveEnvio`, un
   * reenvío devuelve la compra guardada marcada con `comoRepetido` (decisión 212).
   */
  async registrar(dto: CrearCompraDto): Promise<CompraDto> {
    const { id, repetido } = await registrarConClave({
      claveEnvio: dto.claveEnvio,
      restriccion: 'uq_compra_clave_envio',
      buscar: (clave) => this.compraDeLaClave(clave),
      registrar: () => this.registrarEnTransaccion(dto),
    });
    const compra = await this.obtener(id);
    return repetido ? comoRepetido(compra) : compra;
  }

  /** La compra de la clave si la registró el mismo usuario; 400 si es de otro (decisión 209). */
  private async compraDeLaClave(claveEnvio: string): Promise<number | null> {
    const compra = await this.negocios
      .para(Compra)
      .findOne({ where: { claveEnvio } });
    if (!compra) return null;
    exigirReenvio(
      compra,
      this.contexto.obtenerIdUsuario(),
      true,
      'La clave de envío ya se usó en otra compra.',
    );
    return compra.idCompra;
  }

  private async registrarEnTransaccion(dto: CrearCompraDto): Promise<number> {
    const ids = dto.lineas.map((l) => l.idProducto);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'Un producto va una sola vez en la compra.',
      );
    }
    if (!dto.conFactura && dto.numeroFactura !== undefined) {
      throw new BadRequestException(
        'El número de factura solo va en una compra con factura.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      // Pasos 0 y 1: negocio y periodo FOR SHARE (el cambio de régimen espera, decisión 190).
      await this.periodos.asegurarAbierto(manager, dto.fecha);
      // El régimen de su fecha, que no se recalcula (decisión 15).
      const { regimen } = await this.regimenes.vigenteEn(dto.fecha, manager);
      if (dto.conFactura && !regimen!.factura) {
        throw new BadRequestException(
          `El régimen ${regimen!.nombre} no tiene crédito fiscal: registre la compra sin factura.`,
        );
      }
      if (dto.idProveedor !== undefined) {
        await this.negocios
          .para(Proveedor, manager)
          .requireActiveEntity(
            { idProveedor: dto.idProveedor },
            'el proveedor',
          );
      }

      // Paso 2: existencias FOR UPDATE, productos FOR SHARE, regla de orden.
      const { idSucursal } = await this.sucursales.principal(manager);
      const bloqueadas = await this.inventario.bloquearExistencias(manager, {
        idSucursal,
        idProductos: ids,
        fecha: dto.fecha,
      });
      const productos = await this.negocios
        .para(Producto, manager)
        .find({ where: { idProducto: In(ids) } });
      const productoDe = new Map(productos.map((p) => [p.idProducto, p]));
      const entradas = dto.lineas.map((l) => {
        const cantidad = new Decimal(l.cantidad);
        const producto = productoDe.get(l.idProducto)!;
        if (!cantidad.gt(0)) {
          throw new BadRequestException(
            `La cantidad de «${producto.nombre}» debe ser mayor que 0.`,
          );
        }
        const error = errorDeCantidad(producto, cantidad);
        if (error) throw new BadRequestException(error);
        return {
          idProducto: l.idProducto,
          cantidad,
          importe: new Decimal(l.importe),
        };
      });
      // El desglose: IVA del total por mayor resto (decisiones 172, 173 y 192).
      const armada = armarCompra(
        entradas,
        tasasDelDocumento('COMPRA', regimen!, dto.conFactura),
      );

      // Paso 3: correlativo, cabecera y líneas.
      const numero = await this.correlativos.siguiente(manager, 'COMPRA');
      const cabeceras = manager.getRepository(Compra);
      const compra = await cabeceras.save(
        cabeceras.create({
          idSucursal,
          numero,
          fecha: dto.fecha,
          idProveedor: dto.idProveedor ?? null,
          idRegimen: regimen!.idRegimen,
          conFactura: dto.conFactura,
          numeroFactura: dto.numeroFactura ?? null,
          medioPago: dto.medioPago,
          claveEnvio: dto.claveEnvio ?? null,
          totalBruto: armada.totalBruto,
          totalDescuento: armada.totalDescuento,
          totalIva: armada.totalIva,
          totalNeto: armada.totalNeto,
          observacion: dto.observacion || null,
        }),
      );
      const detalles = manager.getRepository(CompraDetalle);
      const guardadas = await detalles.save(
        armada.lineas.map((l) =>
          detalles.create({ idCompra: compra.idCompra, ...l }),
        ),
      );

      // Paso 4: el kardex con el neto exacto (en PEPS, su lote).
      for (const linea of guardadas) {
        await this.inventario.registrarEntrada(manager, bloqueadas, {
          idProducto: linea.idProducto,
          cantidad: linea.cantidad,
          valor: linea.neto,
          costoUnitario: linea.costoUnitario,
          origen: { tipo: 'COMPRA_DETALLE', id: linea.idCompraDetalle },
        });
      }

      // Paso 5: el asiento (sin asiento si vale cero, decisión 191).
      await this.asientos.registrar(manager, {
        origen: { tipo: 'COMPRA', id: compra.idCompra },
        fecha: dto.fecha,
        construido: construidoDeCompra({
          numero,
          medioPago: dto.medioPago,
          totalIva: armada.totalIva,
          totalNeto: armada.totalNeto,
          lineas: armada.lineas,
        }),
      });
      return compra.idCompra;
    });
  }

  /**
   * Anula una compra con el molde de D8: solo sin salidas vigentes posteriores de sus productos
   * (PPP) o con sus lotes sin consumir (PEPS), decisiones 56 y 194; en el mismo mes (55).
   */
  async anular(id: number, motivo: string): Promise<CompraDto> {
    const anulada = await this.dataSource.transaction(async (manager) => {
      const cabeceras = this.negocios.para(Compra, manager);
      const leida = await cabeceras.findOne({ where: { idCompra: id } });
      if (!leida) throw new NotFoundException('No se encontró la compra.');
      await this.periodos.asegurarAbierto(manager, leida.fecha);
      const compra = (await cabeceras.findOne({
        where: { idCompra: id },
        lock: { mode: 'pessimistic_write' },
      }))!;
      if (compra.anulado) {
        throw new BadRequestException('Ya se anuló la compra.');
      }
      const lineas = await this.negocios.para(CompraDetalle, manager).find({
        where: { idCompra: id },
        order: { idCompraDetalle: 'ASC' },
      });
      const bloqueadas = await this.inventario.bloquearParaAnular(manager, {
        idSucursal: compra.idSucursal,
        idProductos: lineas.map((l) => l.idProducto),
        fechaOriginal: compra.fecha,
      });
      for (const linea of lineas) {
        await this.inventario.revertirMovimientos(manager, bloqueadas, {
          tipo: 'COMPRA_DETALLE',
          id: linea.idCompraDetalle,
        });
      }
      await anularRegistro(manager, compra, motivo, 'la compra');

      const origen = { tipo: 'COMPRA' as const, id };
      const asiento = await this.asientos.delDocumento(manager, origen);
      if (asiento) {
        await this.asientos.revertir(manager, {
          idAsiento: asiento.idAsiento,
          fecha: bloqueadas.fecha,
        });
      } else if (construidoDeCompra({ ...compra, lineas }).lineas.length > 0) {
        // Decisión 191: un `null` solo vale para una compra de valor cero.
        throw new Error(
          `La compra ${compra.numero} tiene valor y no tiene asiento automático.`,
        );
      }
      return { numero: compra.numero, fecha: bloqueadas.fecha };
    });
    await this.bitacora.registrar(EVENTOS_BITACORA.ANULACION_DOCUMENTO, {
      documento: 'COMPRA',
      id,
      numero: anulada.numero,
      fecha: anulada.fecha,
    });
    return this.obtener(id);
  }

  async listar(filtro: FiltroComprasDto): Promise<PaginaDe<CompraResumenDto>> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const hoy = this.reloj.hoy();
    const desde = filtro.desde ?? primerDiaDelMes(hoy);
    const hasta = filtro.hasta ?? hoy;
    validateDateRange(desde, hasta, 'desde', 'hasta');
    const consulta = this.negocios
      .para(Compra)
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.proveedor', 'pr')
      .leftJoinAndSelect('pr.persona', 'pe')
      .innerJoinAndSelect('c.regimen', 'r')
      .andWhere('c.fecha BETWEEN :desde AND :hasta', { desde, hasta });
    if (filtro.idProveedor !== undefined) {
      consulta.andWhere('c.idProveedor = :idProveedor', {
        idProveedor: filtro.idProveedor,
      });
    }
    if (!filtro.incluirAnulados) consulta.andWhere('c.anulado = false');
    const [compras, total] = await consulta
      .orderBy('c.fecha', 'DESC')
      .addOrderBy('c.numero', 'DESC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();
    const lineas =
      compras.length === 0
        ? []
        : await this.negocios.para(CompraDetalle).find({
            where: { idCompra: In(compras.map((c) => c.idCompra)) },
          });
    const usuarios = await conUsuarioAnulacion(this.negocios, compras);
    return {
      items: compras.map((c) =>
        this.resumen(
          c,
          lineas.filter((l) => l.idCompra === c.idCompra).length,
          usuarios,
        ),
      ),
      total,
      pagina,
      tamano,
    };
  }

  /** La compra con sus líneas; 404 si no es del negocio. */
  async obtener(id: number): Promise<CompraDto> {
    const compra = await this.negocios.para(Compra).findOne({
      where: { idCompra: id },
      relations: { proveedor: { persona: true }, regimen: true },
    });
    if (!compra) throw new NotFoundException('No se encontró la compra.');
    const lineas = await this.negocios.para(CompraDetalle).find({
      where: { idCompra: id },
      relations: { producto: true },
      order: { idCompraDetalle: 'ASC' },
    });
    const usuarios = await conUsuarioAnulacion(this.negocios, [compra]);
    return {
      ...this.resumen(compra, lineas.length, usuarios),
      observacion: compra.observacion,
      lineas: lineas.map((l) => ({
        idCompraDetalle: l.idCompraDetalle,
        idProducto: l.idProducto,
        codigo: l.producto!.codigo,
        nombre: l.producto!.nombre,
        unidad: l.producto!.unidad,
        cantidad: aCantidad(l.cantidad),
        precioUnitario: aCosto(l.precioUnitario),
        bruto: aMonto(l.bruto),
        descuento: aMonto(l.descuento),
        iva: aMonto(l.iva),
        neto: aMonto(l.neto),
        costoUnitario: aCosto(l.costoUnitario),
      })),
    };
  }

  private resumen(
    compra: Compra,
    cantidadLineas: number,
    usuarios: ReadonlyMap<number, UsuarioAnulacion>,
  ): CompraResumenDto {
    const regimen = compra.regimen as RegimenTributario;
    return {
      idCompra: compra.idCompra,
      numero: compra.numero,
      fecha: compra.fecha,
      proveedor: compra.proveedor
        ? {
            idProveedor: compra.proveedor.idProveedor,
            nombre: nombreCompleto(compra.proveedor.persona!),
          }
        : null,
      regimen: {
        idRegimen: regimen.idRegimen,
        codigo: regimen.codigo,
        nombre: regimen.nombre,
      },
      conFactura: compra.conFactura,
      numeroFactura: compra.numeroFactura,
      medioPago: compra.medioPago,
      cantidadLineas,
      totalBruto: aMonto(compra.totalBruto),
      totalDescuento: aMonto(compra.totalDescuento),
      totalIva: aMonto(compra.totalIva),
      totalNeto: aMonto(compra.totalNeto),
      anulado: compra.anulado,
      motivoAnulacion: compra.motivoAnulacion ?? null,
      usuarioAnulacion:
        compra.usuarioAnulacion !== null
          ? (usuarios.get(compra.usuarioAnulacion) ?? null)
          : null,
    };
  }
}
