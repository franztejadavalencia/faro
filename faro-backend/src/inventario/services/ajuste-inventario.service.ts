import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager, In } from 'typeorm';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { validateDateRange } from '@common/utils/date.utils';
import { anularRegistro } from '@common/utils/anulacion.util';
import { redondearMonto } from '@common/utils/math.utils';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import {
  aCantidad,
  aCosto,
  aMonto,
  datosDePagina,
} from '@catalogo/utils/numeros';
import { AsientoService } from '@contabilidad/services/asiento.service';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { CorrelativoService } from '@plataforma/services/correlativo.service';
import { PeriodoService } from '@plataforma/services/periodo.service';
import { SucursalService } from '@plataforma/services/sucursal.service';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { conUsuarioAnulacion } from '@seguridad/utils/usuario-anulacion';
import { SignoAjuste } from '../constants/inventario.constants';
import {
  AjusteDto,
  AjusteResumenDto,
  CrearAjusteDto,
  FiltroAjustesDto,
} from '../dto/ajuste-inventario.dto';
import { AjusteInventarioDetalle } from '../entities/ajuste-inventario-detalle.entity';
import { AjusteInventario } from '../entities/ajuste-inventario.entity';
import { ExistenciasBloqueadas } from '../types/inventario.types';
import {
  construidoDelAjuste,
  diferenciaDeConteo,
  errorDeCantidad,
  SIGNO_POR_TIPO,
} from '../utils/ajustes';
import { InventarioService } from './inventario.service';

const CERO = new Decimal(0);

/** Una línea ya resuelta: signo, cantidad, costo y valor, lista para insertar. */
interface LineaResuelta {
  idProducto: number;
  signo: SignoAjuste;
  cantidad: Decimal;
  costoUnitario: Decimal;
  valor: Decimal;
}

/**
 * Inventario inicial y ajustes (spec §4.3 y §4.5; decisiones 29, 55, 56, 178, 191 y 194 a 203). Es
 * el molde de los documentos de D9 a D11: registrar y anular siguen el orden de §9 en una
 * transacción (ver la sección «Ajustes (D8)» del `CLAUDE.md` del backend).
 */
@Injectable()
export class AjusteInventarioService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly periodos: PeriodoService,
    private readonly sucursales: SucursalService,
    private readonly correlativos: CorrelativoService,
    private readonly inventario: InventarioService,
    private readonly asientos: AsientoService,
    private readonly bitacora: BitacoraService,
  ) {}

  /** Registra un ajuste: cabecera, líneas, kardex y asiento, en una transacción (§9). */
  async registrar(dto: CrearAjusteDto): Promise<AjusteDto> {
    const ids = dto.lineas.map((l) => l.idProducto);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'Un producto va una sola vez en el ajuste.',
      );
    }
    if (dto.tipo === 'INICIAL') {
      if (dto.lineas.some((l) => l.costoUnitario === undefined)) {
        throw new BadRequestException(
          'El inventario inicial lleva el costo unitario de cada producto.',
        );
      }
    } else if (!dto.fecha) {
      throw new BadRequestException('Indique la fecha del ajuste.');
    }

    const idAjuste = await this.dataSource.transaction(async (manager) => {
      // Pasos 0 y 1: la fecha y su periodo (el inicial, con la de inicio, decisión 178).
      const negocio = await manager
        .getRepository(Negocio)
        .findOneByOrFail({ idNegocio: idNegocioDelContexto(this.contexto) });
      const fecha =
        dto.tipo === 'INICIAL' ? negocio.fechaInicio : (dto.fecha as string);
      if (dto.tipo === 'INICIAL' && dto.fecha && dto.fecha !== fecha) {
        throw new BadRequestException(
          'El inventario inicial lleva la fecha de inicio del negocio.',
        );
      }
      await this.periodos.asegurarAbierto(manager, fecha);

      // Paso 2: existencias FOR UPDATE, productos FOR SHARE, regla de orden.
      const { idSucursal } = await this.sucursales.principal(manager);
      const bloqueadas = await this.inventario.bloquearExistencias(manager, {
        idSucursal,
        idProductos: ids,
        fecha,
      });
      const productos = await this.negocios
        .para(Producto, manager)
        .find({ where: { idProducto: In(ids) } });
      const productoDe = new Map(productos.map((p) => [p.idProducto, p]));
      if (dto.tipo === 'INICIAL') {
        await this.exigirInicialPosible(manager, idSucursal, ids, productoDe);
      }
      const lineas = await this.resolverLineas(
        manager,
        dto,
        bloqueadas,
        productoDe,
      );

      // Paso 3: correlativo, cabecera y líneas.
      const numero = await this.correlativos.siguiente(
        manager,
        'AJUSTE_INVENTARIO',
      );
      const cabeceras = manager.getRepository(AjusteInventario);
      const ajuste = await cabeceras.save(
        cabeceras.create({
          idSucursal,
          numero,
          fecha,
          tipo: dto.tipo,
          motivo: dto.motivo,
        }),
      );
      const detalles = manager.getRepository(AjusteInventarioDetalle);
      const guardadas = await detalles.save(
        lineas.map((l) =>
          detalles.create({
            idAjusteInventario: ajuste.idAjusteInventario,
            idProducto: l.idProducto,
            signo: l.signo,
            cantidad: l.cantidad,
            costoUnitario: l.costoUnitario,
            valor: l.valor,
          }),
        ),
      );

      // Paso 4: kardex (la salida comprueba el valor que ya está en su línea, decisión 200).
      for (const linea of guardadas) {
        const origen = {
          tipo: 'AJUSTE_INVENTARIO_DETALLE' as const,
          id: linea.idAjusteInventarioDetalle,
        };
        if (linea.signo === 1) {
          await this.inventario.registrarEntrada(manager, bloqueadas, {
            idProducto: linea.idProducto,
            cantidad: linea.cantidad,
            valor: linea.valor,
            costoUnitario: linea.costoUnitario,
            origen,
          });
        } else {
          await this.inventario.registrarSalida(manager, bloqueadas, {
            idProducto: linea.idProducto,
            cantidad: linea.cantidad,
            valorEsperado: linea.valor,
            origen,
          });
        }
      }

      // Paso 5: el asiento (sin asiento si vale cero, decisión 191).
      await this.asientos.registrar(manager, {
        origen: { tipo: 'AJUSTE_INVENTARIO', id: ajuste.idAjusteInventario },
        fecha,
        construido: construidoDelAjuste({ numero, tipo: dto.tipo, lineas }),
      });
      return ajuste.idAjusteInventario;
    });
    return this.obtener(idAjuste);
  }

  /**
   * Anula un ajuste (decisiones 55, 56, 191, 193 a 195 y 198) con el orden de §9: la cabecera sin
   * bloqueo para saber su fecha, el periodo, la cabecera `FOR UPDATE` (dos anulaciones a la vez se
   * ponen en fila), las existencias con la fecha de la anulación, el kardex inverso, la marca de
   * anulado y el asiento inverso. La bitácora va después del `COMMIT` (decisión 203).
   */
  async anular(id: number, motivo: string): Promise<AjusteDto> {
    const anulado = await this.dataSource.transaction(async (manager) => {
      const cabeceras = this.negocios.para(AjusteInventario, manager);
      const leido = await cabeceras.findOne({
        where: { idAjusteInventario: id },
      });
      if (!leido) throw new NotFoundException('No se encontró el ajuste.');
      await this.periodos.asegurarAbierto(manager, leido.fecha);
      const ajuste = (await cabeceras.findOne({
        where: { idAjusteInventario: id },
        lock: { mode: 'pessimistic_write' },
      }))!;
      if (ajuste.anulado) {
        throw new BadRequestException('Ya se anuló el ajuste.');
      }
      const lineas = await this.negocios
        .para(AjusteInventarioDetalle, manager)
        .find({
          where: { idAjusteInventario: id },
          order: { idAjusteInventarioDetalle: 'ASC' },
        });
      const bloqueadas = await this.inventario.bloquearParaAnular(manager, {
        idSucursal: ajuste.idSucursal,
        idProductos: lineas.map((l) => l.idProducto),
        fechaOriginal: ajuste.fecha,
      });
      for (const linea of lineas) {
        await this.inventario.revertirMovimientos(manager, bloqueadas, {
          tipo: 'AJUSTE_INVENTARIO_DETALLE',
          id: linea.idAjusteInventarioDetalle,
        });
      }
      await anularRegistro(manager, ajuste, motivo, 'el ajuste');

      const origen = { tipo: 'AJUSTE_INVENTARIO' as const, id };
      const asiento = await this.asientos.delDocumento(manager, origen);
      if (asiento) {
        await this.asientos.revertir(manager, {
          idAsiento: asiento.idAsiento,
          fecha: bloqueadas.fecha,
        });
      } else if (
        construidoDelAjuste({
          numero: ajuste.numero,
          tipo: ajuste.tipo,
          lineas,
        }).lineas.length > 0
      ) {
        // Decisión 191: un `null` solo vale para un documento de valor cero.
        throw new Error(
          `El ajuste ${ajuste.numero} tiene valor y no tiene asiento automático.`,
        );
      }
      return { numero: ajuste.numero, fecha: bloqueadas.fecha };
    });
    await this.bitacora.registrar(EVENTOS_BITACORA.ANULACION_DOCUMENTO, {
      documento: 'AJUSTE_INVENTARIO',
      id,
      numero: anulado.numero,
      fecha: anulado.fecha,
    });
    return this.obtener(id);
  }

  async listar(filtro: FiltroAjustesDto): Promise<PaginaDe<AjusteResumenDto>> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const hoy = this.reloj.hoy();
    const desde = filtro.desde ?? primerDiaDelMes(hoy);
    const hasta = filtro.hasta ?? hoy;
    validateDateRange(desde, hasta, 'desde', 'hasta');
    const consulta = this.negocios
      .para(AjusteInventario)
      .createQueryBuilder('a')
      .andWhere('a.fecha BETWEEN :desde AND :hasta', { desde, hasta });
    if (filtro.tipo) consulta.andWhere('a.tipo = :tipo', { tipo: filtro.tipo });
    if (!filtro.incluirAnulados) consulta.andWhere('a.anulado = false');
    const [ajustes, total] = await consulta
      .orderBy('a.fecha', 'DESC')
      .addOrderBy('a.numero', 'DESC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();
    const lineas =
      ajustes.length === 0
        ? []
        : await this.negocios.para(AjusteInventarioDetalle).find({
            where: {
              idAjusteInventario: In(ajustes.map((a) => a.idAjusteInventario)),
            },
          });
    const usuarios = await conUsuarioAnulacion(this.negocios, ajustes);
    return {
      items: ajustes.map((a) => {
        const suyas = lineas.filter(
          (l) => l.idAjusteInventario === a.idAjusteInventario,
        );
        return this.resumen(a, suyas, usuarios);
      }),
      total,
      pagina,
      tamano,
    };
  }

  /** El ajuste con sus líneas; 404 si no es del negocio. */
  async obtener(id: number): Promise<AjusteDto> {
    const ajuste = await this.negocios
      .para(AjusteInventario)
      .findOne({ where: { idAjusteInventario: id } });
    if (!ajuste) throw new NotFoundException('No se encontró el ajuste.');
    const lineas = await this.negocios.para(AjusteInventarioDetalle).find({
      where: { idAjusteInventario: id },
      relations: { producto: true },
      order: { idAjusteInventarioDetalle: 'ASC' },
    });
    const usuarios = await conUsuarioAnulacion(this.negocios, [ajuste]);
    return {
      ...this.resumen(ajuste, lineas, usuarios),
      lineas: lineas.map((l) => ({
        idAjusteInventarioDetalle: l.idAjusteInventarioDetalle,
        idProducto: l.idProducto,
        codigo: l.producto!.codigo,
        nombre: l.producto!.nombre,
        unidad: l.producto!.unidad,
        signo: l.signo,
        cantidad: aCantidad(l.cantidad),
        costoUnitario: aCosto(l.costoUnitario),
        valor: aMonto(l.valor),
      })),
    };
  }

  /**
   * Decisión 178 con la 202: un producto entra una sola vez en un inicial vigente, y no entra si ya
   * tiene en el kardex de la sucursal un movimiento que no viene de un `INICIAL` (anulado o no). Va
   * con las existencias bloqueadas: dos tandas a la vez del mismo producto se ponen en fila.
   */
  private async exigirInicialPosible(
    manager: EntityManager,
    idSucursal: number,
    ids: readonly number[],
    productoDe: ReadonlyMap<number, Producto>,
  ): Promise<void> {
    const nombres = (filas: { id_producto: number }[]) =>
      filas.map((f) => `«${productoDe.get(f.id_producto)?.nombre}»`).join(', ');
    const idNegocio = idNegocioDelContexto(this.contexto);
    const enInicial = await manager.query<{ id_producto: number }[]>(
      `SELECT DISTINCT d.id_producto
         FROM ajuste_inventario_detalle d
         JOIN ajuste_inventario a ON a.id_ajuste_inventario = d.id_ajuste_inventario
        WHERE d.id_negocio = $1 AND a.tipo = 'INICIAL' AND NOT a.anulado
          AND d.id_producto = ANY($2::int[])
        ORDER BY d.id_producto`,
      [idNegocio, ids],
    );
    if (enInicial.length > 0) {
      throw new BadRequestException(
        `Ya están en un inventario inicial vigente: ${nombres(enInicial)}. Anule ese ajuste para cargarlos de nuevo.`,
      );
    }
    const conMovimientos = await manager.query<{ id_producto: number }[]>(
      `SELECT DISTINCT k.id_producto
         FROM kardex_movimiento k
         LEFT JOIN ajuste_inventario_detalle d
           ON d.id_ajuste_inventario_detalle = k.id_ajuste_inventario_detalle
         LEFT JOIN ajuste_inventario a ON a.id_ajuste_inventario = d.id_ajuste_inventario
        WHERE k.id_negocio = $1 AND k.id_sucursal = $2 AND k.id_producto = ANY($3::int[])
          AND a.tipo IS DISTINCT FROM 'INICIAL'
        ORDER BY k.id_producto`,
      [idNegocio, idSucursal, ids],
    );
    if (conMovimientos.length > 0) {
      throw new BadRequestException(
        `Ya tienen movimientos: ${nombres(conMovimientos)}. Cárguelos con un sobrante o un conteo.`,
      );
    }
  }

  /**
   * Signo, cantidad, costo y valor de cada línea, con las existencias bloqueadas: el `CONTEO` por
   * diferencia (decisión 199), la entrada al costo indicado o al vigente (decisión 201) y la salida
   * al valor de `valuarSalida` (decisión 200).
   */
  private async resolverLineas(
    manager: EntityManager,
    dto: CrearAjusteDto,
    bloqueadas: ExistenciasBloqueadas,
    productoDe: ReadonlyMap<number, Producto>,
  ): Promise<LineaResuelta[]> {
    const resueltas: LineaResuelta[] = [];
    for (const linea of dto.lineas) {
      const producto = productoDe.get(linea.idProducto)!;
      const { existencia } = bloqueadas.porProducto.get(linea.idProducto)!;
      const pedida = new Decimal(linea.cantidad);
      const errorCantidad = errorDeCantidad(producto, pedida);
      if (errorCantidad) throw new BadRequestException(errorCantidad);

      let signo: SignoAjuste;
      let cantidad: Decimal;
      const fijo = SIGNO_POR_TIPO[dto.tipo];
      if (fijo === null) {
        const diferencia = diferenciaDeConteo(pedida, existencia.cantidad);
        if (!diferencia) continue;
        ({ signo, cantidad } = diferencia);
      } else {
        if (!pedida.gt(0)) {
          throw new BadRequestException(
            `La cantidad de «${producto.nombre}» debe ser mayor que 0.`,
          );
        }
        signo = fijo;
        cantidad = pedida;
      }

      if (signo === 1) {
        let costo: Decimal;
        if (linea.costoUnitario !== undefined) {
          costo = new Decimal(linea.costoUnitario);
        } else {
          costo = existencia.costoPromedio;
          if (costo.isZero()) {
            throw new BadRequestException(
              `Indique el costo unitario de «${producto.nombre}»: no tiene costo vigente.`,
            );
          }
        }
        resueltas.push({
          idProducto: linea.idProducto,
          signo,
          cantidad,
          costoUnitario: costo,
          valor: redondearMonto(cantidad.times(costo)),
        });
      } else {
        const { valor, costoUnitario } = await this.inventario.valuarSalida(
          manager,
          bloqueadas,
          { idProducto: linea.idProducto, cantidad },
        );
        resueltas.push({
          idProducto: linea.idProducto,
          signo,
          cantidad,
          costoUnitario,
          valor,
        });
      }
    }
    if (resueltas.length === 0) {
      throw new BadRequestException(
        'El conteo coincide con el stock: no hay diferencias que ajustar.',
      );
    }
    return resueltas;
  }

  private resumen(
    ajuste: AjusteInventario,
    lineas: readonly AjusteInventarioDetalle[],
    usuarios: ReadonlyMap<number, { idUsuario: number; nombre: string }>,
  ): AjusteResumenDto {
    return {
      idAjusteInventario: ajuste.idAjusteInventario,
      numero: ajuste.numero,
      fecha: ajuste.fecha,
      tipo: ajuste.tipo,
      motivo: ajuste.motivo,
      cantidadLineas: lineas.length,
      totalValor: aMonto(lineas.reduce((s, l) => s.plus(l.valor), CERO)),
      anulado: ajuste.anulado,
      motivoAnulacion: ajuste.motivoAnulacion ?? null,
      usuarioAnulacion:
        ajuste.usuarioAnulacion !== null
          ? (usuarios.get(ajuste.usuarioAnulacion) ?? null)
          : null,
    };
  }
}
