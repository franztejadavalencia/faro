import { Injectable, NotFoundException } from '@nestjs/common';
import { Brackets } from 'typeorm';
import { Decimal } from 'decimal.js';
import { Reloj } from '@common/reloj/reloj';
import { validateDateRange } from '@common/utils/date.utils';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import {
  aCantidad,
  aCosto,
  aMonto,
  datosDePagina,
} from '@catalogo/utils/numeros';
import { SucursalService } from '@plataforma/services/sucursal.service';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { escaparLike } from '@seguridad/persona/services/persona.service';
import {
  DocumentoKardexDto,
  FiltroKardexDto,
  FiltroStockDto,
  KardexDto,
  StockValoradoDto,
} from '../dto/inventario.dto';
import { Existencia } from '../entities/existencia.entity';
import { KardexMovimiento } from '../entities/kardex-movimiento.entity';

const CERO = new Decimal(0);

/**
 * Lecturas del inventario (spec §4.5, D8): el stock valorado con aviso de mínimo y el kardex por
 * producto. Todo de la sucursal principal (decisión 145) y con el negocio del contexto. El
 * controlador omite costos y valores sin `inventario.ver_costos` (decisión 100).
 */
@Injectable()
export class InventarioConsultaService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly sucursales: SucursalService,
    private readonly reloj: Reloj,
  ) {}

  /** Productos activos con su stock y valor; `totalValor` es el de todo el filtro. */
  async stock(filtro: FiltroStockDto): Promise<StockValoradoDto> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const { idSucursal } = await this.sucursales.principal();
    const consulta = this.negocios
      .para(Producto)
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.linea', 'l')
      .leftJoin(
        Existencia,
        'e',
        'e.id_producto = p.id_producto AND e.id_sucursal = :idSucursal',
        { idSucursal },
      )
      .andWhere('p.idEstado = 1');
    if (filtro.idLinea !== undefined) {
      consulta.andWhere('p.idLinea = :idLinea', { idLinea: filtro.idLinea });
    }
    if (filtro.q) {
      const patron = `%${escaparLike(filtro.q)}%`;
      consulta.andWhere(
        new Brackets((q) =>
          q
            .where('p.codigo ILIKE :patron', { patron })
            .orWhere('p.nombre ILIKE :patron', { patron }),
        ),
      );
    }
    if (filtro.soloBajoMinimo) {
      consulta.andWhere('p.stock_minimo > COALESCE(e.cantidad, 0)');
    }
    const suma = await consulta
      .clone()
      .select('COALESCE(SUM(e.valor), 0)', 'total')
      .getRawOne<{ total: string }>();
    const [productos, total] = await consulta
      .orderBy('p.nombre', 'ASC')
      .addOrderBy('p.idProducto', 'ASC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();
    const existencias =
      productos.length === 0
        ? []
        : await this.negocios.para(Existencia).find({
            where: productos.map((p) => ({
              idProducto: p.idProducto,
              idSucursal,
            })),
          });
    const deProducto = new Map(existencias.map((e) => [e.idProducto, e]));
    return {
      items: productos.map((p) => {
        const e = deProducto.get(p.idProducto);
        const stock = e?.cantidad ?? CERO;
        return {
          idProducto: p.idProducto,
          codigo: p.codigo,
          nombre: p.nombre,
          unidad: p.unidad,
          linea: { idLinea: p.linea!.idLinea, nombre: p.linea!.nombre },
          stock: aCantidad(stock),
          stockMinimo: aCantidad(p.stockMinimo),
          bajoMinimo: stock.lt(p.stockMinimo),
          costoPromedio: aCosto(e?.costoPromedio ?? CERO),
          valor: aMonto(e?.valor ?? CERO),
        };
      }),
      total,
      pagina,
      tamano,
      totalValor: aMonto(new Decimal(suma?.total ?? 0)),
    };
  }

  /**
   * Kardex de un producto (404 si es de otro negocio): el saldo antes de `desde` y los movimientos
   * del rango en orden `(fecha, id)`, con su documento.
   */
  async kardex(
    idProducto: number,
    filtro: FiltroKardexDto,
  ): Promise<KardexDto> {
    const producto = await this.negocios
      .para(Producto)
      .findOne({ where: { idProducto } });
    if (!producto) throw new NotFoundException('No se encontró el producto.');
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const hoy = this.reloj.hoy();
    const desde = filtro.desde ?? primerDiaDelMes(hoy);
    const hasta = filtro.hasta ?? hoy;
    validateDateRange(desde, hasta, 'desde', 'hasta');
    const { idSucursal } = await this.sucursales.principal();
    const kardex = this.negocios.para(KardexMovimiento);

    const anterior = await kardex
      .createQueryBuilder('k')
      .andWhere('k.idProducto = :idProducto', { idProducto })
      .andWhere('k.idSucursal = :idSucursal', { idSucursal })
      .andWhere('k.fecha < :desde', { desde })
      .orderBy('k.fecha', 'DESC')
      .addOrderBy('k.idKardexMovimiento', 'DESC')
      .getOne();

    const [movimientos, total] = await kardex
      .createQueryBuilder('k')
      .leftJoinAndSelect('k.compraDetalle', 'cd')
      .leftJoinAndSelect('cd.compra', 'c')
      .leftJoinAndSelect('k.ventaDetalle', 'vd')
      .leftJoinAndSelect('vd.venta', 'v')
      .leftJoinAndSelect('k.ajusteInventarioDetalle', 'ad')
      .leftJoinAndSelect('ad.ajusteInventario', 'a')
      .andWhere('k.idProducto = :idProducto', { idProducto })
      .andWhere('k.idSucursal = :idSucursal', { idSucursal })
      .andWhere('k.fecha BETWEEN :desde AND :hasta', { desde, hasta })
      .orderBy('k.fecha', 'ASC')
      .addOrderBy('k.idKardexMovimiento', 'ASC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();

    return {
      producto: {
        idProducto: producto.idProducto,
        codigo: producto.codigo,
        nombre: producto.nombre,
        unidad: producto.unidad,
      },
      desde,
      hasta,
      saldoAnterior: {
        cantidad: aCantidad(anterior?.saldoCantidad ?? CERO),
        valor: aMonto(anterior?.saldoValor ?? CERO),
      },
      items: movimientos.map((k) => ({
        idKardexMovimiento: k.idKardexMovimiento,
        fecha: k.fecha,
        tipo: k.tipo,
        esAnulacion: k.idKardexMovimientoRevertido !== null,
        documento: documentoDe(k),
        cantidad: aCantidad(k.cantidad),
        costoUnitario: aCosto(k.costoUnitario),
        valor: aMonto(k.valor),
        saldoCantidad: aCantidad(k.saldoCantidad),
        saldoValor: aMonto(k.saldoValor),
      })),
      total,
      pagina,
      tamano,
    };
  }
}

/** El documento de la línea que originó el movimiento. */
function documentoDe(k: KardexMovimiento): DocumentoKardexDto {
  if (k.compraDetalle?.compra) {
    const c = k.compraDetalle.compra;
    return { tipo: 'COMPRA', id: c.idCompra, numero: c.numero };
  }
  if (k.ventaDetalle?.venta) {
    const v = k.ventaDetalle.venta;
    return { tipo: 'VENTA', id: v.idVenta, numero: v.numero };
  }
  const a = k.ajusteInventarioDetalle!.ajusteInventario!;
  return {
    tipo: 'AJUSTE_INVENTARIO',
    id: a.idAjusteInventario,
    numero: a.numero,
  };
}
