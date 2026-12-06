import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { aMonto } from '@catalogo/utils/numeros';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { CodigoSistema, TipoCuenta } from '../constants/plan-cuentas.constants';
import { CuadreDto, FiltroCuadreDto } from '../dto/cuadre.dto';
import { armarCuadre, Cuadre } from '../utils/cuadre';
import { rangoDelMes } from '../utils/mes-contable';
import { enLecturaConsistente, resolverMes } from './mes-consulta';

/** El cuadre de un mes y su rango, para la vista (D12) y el cierre (D13). */
export interface CuadreDelMes extends Cuadre {
  mes: string;
  desde: string;
  hasta: string;
}

/**
 * Control de cuadre de spec §5.10 (`architecture.md` §8; decisiones 29, 213 y A1). Consultas SQL que
 * reciben el `idNegocio` (§6) y, si hace falta, el `manager` de la transacción de quien llama (el
 * cierre de D13); `armarCuadre` hace las cuentas. Lee el kardex con SQL: `ContabilidadModule` no
 * importa `InventarioModule` (que lo importa a él).
 */
@Injectable()
export class CuadreService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
  ) {}

  /** El cuadre de `mes` (`AAAA-MM`) del negocio, sin validar el mes (lo valida quien llama). */
  async delMes(
    idNegocio: number,
    mes: string,
    manager?: EntityManager,
  ): Promise<CuadreDelMes> {
    const ejecutor = manager ?? this.dataSource.manager;
    const { desde, hasta } = rangoDelMes(mes);
    const cuentas = await ejecutor.query<
      {
        id_cuenta: number;
        tipo: TipoCuenta;
        codigo_sistema: CodigoSistema | null;
        id_cuenta_padre: number | null;
      }[]
    >(
      `SELECT id_cuenta, tipo, codigo_sistema, id_cuenta_padre FROM cuenta WHERE id_negocio = $1`,
      [idNegocio],
    );
    // Los movimientos del mes por cuenta y producto.
    const movimientos = await ejecutor.query<
      {
        id_cuenta: number;
        id_producto: number | null;
        debe: string;
        haber: string;
      }[]
    >(
      `SELECT d.id_cuenta, d.id_producto, sum(d.debe) AS debe, sum(d.haber) AS haber
         FROM asiento_detalle d JOIN asiento a ON a.id_asiento = d.id_asiento
        WHERE d.id_negocio = $1 AND a.fecha BETWEEN $2 AND $3
        GROUP BY d.id_cuenta, d.id_producto`,
      [idNegocio, desde, hasta],
    );
    // Igualdad 1 (A1): el saldo de Inventario de cada producto al fin del mes, de siempre…
    const inventario = await ejecutor.query<
      { id_producto: number | null; saldo: string }[]
    >(
      `SELECT d.id_producto, sum(d.debe - d.haber) AS saldo
         FROM asiento_detalle d
         JOIN asiento a ON a.id_asiento = d.id_asiento
         JOIN cuenta c ON c.id_cuenta = d.id_cuenta
        WHERE d.id_negocio = $1 AND c.codigo_sistema = 'INVENTARIO' AND a.fecha <= $2
        GROUP BY d.id_producto`,
      [idNegocio, hasta],
    );
    // …y el stock valorado del kardex: la última fila con fecha <= fin de mes por producto y
    // sucursal (por las decisiones 54 y 55, el orden de los ids es el cronológico).
    const kardex = await ejecutor.query<
      { id_producto: number; valor: string }[]
    >(
      `SELECT u.id_producto, sum(u.saldo_valor) AS valor FROM (
         SELECT DISTINCT ON (k.id_producto, k.id_sucursal) k.id_producto, k.saldo_valor
           FROM kardex_movimiento k
          WHERE k.id_negocio = $1 AND k.fecha <= $2
          ORDER BY k.id_producto, k.id_sucursal, k.fecha DESC, k.id_kardex_movimiento DESC
       ) u
       GROUP BY u.id_producto`,
      [idNegocio, hasta],
    );
    const cuadre = armarCuadre({
      cuentas: cuentas.map((c) => ({
        idCuenta: c.id_cuenta,
        tipo: c.tipo,
        codigoSistema: c.codigo_sistema,
        idCuentaPadre: c.id_cuenta_padre,
      })),
      movimientos: movimientos.map((m) => ({
        idCuenta: m.id_cuenta,
        idProducto: m.id_producto,
        debe: new Decimal(m.debe),
        haber: new Decimal(m.haber),
      })),
      inventario: inventario.map((s) => ({
        idProducto: s.id_producto,
        saldo: new Decimal(s.saldo),
      })),
      kardex: kardex.map((k) => ({
        idProducto: k.id_producto,
        valor: new Decimal(k.valor),
      })),
    });
    return { mes, desde, hasta, ...cuadre };
  }

  /** La vista del cuadre (`cuadre.ver`): el negocio del contexto, nunca de la consulta. */
  consultar(filtro: FiltroCuadreDto): Promise<CuadreDto> {
    return enLecturaConsistente(this.dataSource, (m) =>
      this.consultarEn(m, filtro),
    );
  }

  private async consultarEn(
    m: EntityManager,
    filtro: FiltroCuadreDto,
  ): Promise<CuadreDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { mes } = await resolverMes(
      m,
      idNegocio,
      this.reloj.hoy(),
      filtro.mes,
    );
    const c = await this.delMes(idNegocio, mes, m);
    const ids = [
      ...new Set([
        ...c.porProducto.map((p) => p.idProducto),
        ...c.inventario.diferencias
          .map((x) => x.idProducto)
          .filter((id): id is number => id !== null),
      ]),
    ];
    const productos =
      ids.length === 0
        ? []
        : await m.query<
            { id_producto: number; codigo: string; nombre: string }[]
          >(
            `SELECT id_producto, codigo, nombre FROM producto
              WHERE id_negocio = $1 AND id_producto = ANY($2::int[])`,
            [idNegocio, ids],
          );
    const productoDe = new Map(
      productos.map((p) => [
        p.id_producto,
        { idProducto: p.id_producto, codigo: p.codigo, nombre: p.nombre },
      ]),
    );
    return {
      mes: c.mes,
      desde: c.desde,
      hasta: c.hasta,
      cuadra: c.cuadra,
      igualdades: {
        inventario: {
          auxiliares: aMonto(c.inventario.auxiliares),
          cuenta: aMonto(c.inventario.cuenta),
          kardex: aMonto(c.inventario.kardex),
          diferencias: c.inventario.diferencias.map((x) => ({
            producto:
              x.idProducto === null ? null : productoDe.get(x.idProducto)!,
            contable: aMonto(x.contable),
            kardex: aMonto(x.kardex),
            diferencia: aMonto(x.diferencia),
          })),
          cuadra: c.inventario.cuadra,
        },
        ventas: {
          auxiliares: aMonto(c.ventas.auxiliares),
          cuenta: aMonto(c.ventas.cuenta),
          cuadra: c.ventas.cuadra,
        },
        resultado: {
          utilidadProductos: aMonto(c.resultado.utilidadProductos),
          resultadoContable: aMonto(c.resultado.resultadoContable),
          cuadra: c.resultado.cuadra,
        },
      },
      porProducto: c.porProducto.map((p) => ({
        producto: productoDe.get(p.idProducto)!,
        ventas: aMonto(p.ventas),
        it: aMonto(p.it),
        ventaNeta: aMonto(p.ventaNeta),
        costoVenta: aMonto(p.costoVenta),
        perdidas: aMonto(p.perdidas),
        sobrantes: aMonto(p.sobrantes),
        perdidaInventario: aMonto(p.perdidaInventario),
        margenContribucion: aMonto(p.margenContribucion),
      })),
      gastos: aMonto(c.gastos),
      resultadoContable: aMonto(c.resultadoContable),
    };
  }
}
