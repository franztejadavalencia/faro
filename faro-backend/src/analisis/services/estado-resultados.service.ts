import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { aCantidad, aMonto } from '@catalogo/utils/numeros';
import { ResultadoMensualService } from '@cierre/services/resultado-mensual.service';
import {
  enLecturaConsistente,
  resolverMes,
} from '@contabilidad/services/mes-consulta';
import type { CriterioProrrateo } from '@plataforma/constants/plataforma.constants';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import {
  EstadoResultadosDto,
  FiltroEstadoResultadosDto,
  FiltroRankingDto,
  LIMITE_RANKING_POR_DEFECTO,
  LineaResultadoDto,
  ProductoResultadoDto,
  RankingDto,
  TotalesResultadoDto,
} from '../dto/analisis.dto';
import {
  armarEstadoResultados,
  armarRanking,
  EstadoArmado,
  FilaDeProducto,
  ResultadoLinea,
  ResultadoProducto,
} from '../utils/estado-resultados';

export const AVISO_PRORRATEO =
  'El prorrateo manual por línea no está completo: todo el gasto queda sin asignar. Corríjalo antes de cerrar el mes.';
export const AVISO_CUADRE =
  'El cuadre del mes no cuadra: revise el control de cuadre antes de cerrar el mes.';

export interface EstadoDelMes {
  mes: string;
  estado: 'CERRADO' | 'PRELIMINAR';
  criterio: CriterioProrrateo;
  avisos: string[];
  armado: EstadoArmado;
}

const monto = (d: Decimal) => aMonto(d);
const porcentaje = (d: Decimal | null) => (d === null ? null : aMonto(d));

/**
 * Estado de resultados de un mes y ranking (spec §4.10 y §5.5, D14). Solo lee: un mes cerrado es
 * su foto (decisión 176); uno abierto, el cálculo en vivo de `ResultadoMensualService` marcado
 * `PRELIMINAR`. El estado del periodo y la lectura van en la **misma** instantánea
 * (`enLecturaConsistente`, agregado A1): una reapertura o un cierre en medio no mezclan ambos.
 */
@Injectable()
export class EstadoResultadosService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly resultados: ResultadoMensualService,
  ) {}

  consultar(filtro: FiltroEstadoResultadosDto): Promise<EstadoResultadosDto> {
    return enLecturaConsistente(this.dataSource, async (m) => {
      const e = await this.estadoEn(m, filtro.mes);
      return {
        mes: e.mes,
        estado: e.estado,
        criterio: e.criterio,
        avisos: e.avisos,
        productos: e.armado.productos.map((p) => this.productoDto(p)),
        lineas: e.armado.lineas.map((l) => this.lineaDto(l)),
        totales: this.totalesDto(e.armado),
      };
    });
  }

  ranking(filtro: FiltroRankingDto): Promise<RankingDto> {
    const limite = filtro.limite ?? LIMITE_RANKING_POR_DEFECTO;
    return enLecturaConsistente(this.dataSource, async (m) => {
      const e = await this.estadoEn(m, filtro.mes);
      const productos = armarRanking(
        e.armado.productos,
        (p) => p.codigo,
        limite,
      );
      const lineas = armarRanking(e.armado.lineas, (l) => l.nombre, limite);
      const deProducto = ({
        posicion,
        fila: p,
      }: {
        posicion: number;
        fila: ResultadoProducto;
      }) => ({
        posicion,
        idProducto: p.idProducto,
        codigo: p.codigo,
        nombre: p.nombre,
        linea: p.nombreLinea,
        ventaNeta: monto(p.ventaNeta),
        margenContribucion: monto(p.margenContribucion),
        gastoAsignado: monto(p.gastoAsignado),
        utilidadNeta: monto(p.utilidadNeta),
      });
      const deLinea = ({
        posicion,
        fila: l,
      }: {
        posicion: number;
        fila: ResultadoLinea;
      }) => ({
        posicion,
        idLinea: l.idLinea,
        nombre: l.nombre,
        ventaNeta: monto(l.ventaNeta),
        margenContribucion: monto(l.margenContribucion),
        gastoAsignado: monto(l.gastoAsignado),
        utilidadNeta: monto(l.utilidadNeta),
      });
      return {
        mes: e.mes,
        estado: e.estado,
        avisos: e.avisos,
        limite,
        productos: {
          gana: productos.gana.map(deProducto),
          pierde: productos.pierde.map(deProducto),
        },
        lineas: {
          gana: lineas.gana.map(deLinea),
          pierde: lineas.pierde.map(deLinea),
        },
      };
    });
  }

  private async estadoEn(
    m: EntityManager,
    mesPedido: string | undefined,
  ): Promise<EstadoDelMes> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { mes } = await resolverMes(
      m,
      idNegocio,
      this.reloj.hoy(),
      mesPedido,
    );
    return this.delMes(m, idNegocio, mes);
  }

  /**
   * El estado de `mes` (ya validado) con el `manager` recibido: la foto si el periodo está cerrado, la
   * vista preliminar si no. Lo usa también el dashboard (D15) para leer toda la serie en una sola
   * instantánea; el estado del periodo se lee aquí, dentro de ella (agregado A1 de D14).
   */
  async delMes(
    m: EntityManager,
    idNegocio: number,
    mes: string,
  ): Promise<EstadoDelMes> {
    const periodo = await m.query<{ estado: string }[]>(
      'SELECT estado FROM periodo WHERE id_negocio = $1 AND anio = $2 AND mes = $3',
      [idNegocio, Number(mes.slice(0, 4)), Number(mes.slice(5, 7))],
    );
    return periodo[0]?.estado === 'CERRADO'
      ? this.delCierre(m, idNegocio, mes)
      : this.preliminar(m, idNegocio, mes);
  }

  /** La foto del cierre, con la línea que tenía cada producto al cerrar (decisión 176). */
  private async delCierre(
    m: EntityManager,
    idNegocio: number,
    mes: string,
  ): Promise<EstadoDelMes> {
    const anio = Number(mes.slice(0, 4));
    const numero = Number(mes.slice(5, 7));
    const cabeceras = await m.query<
      {
        criterio_prorrateo: CriterioProrrateo;
        gasto_total: string;
        gasto_sin_asignar: string;
      }[]
    >(
      `SELECT r.criterio_prorrateo, r.gasto_total, r.gasto_sin_asignar
         FROM resultado_mensual r JOIN periodo p ON p.id_periodo = r.id_periodo
        WHERE r.id_negocio = $1 AND p.anio = $2 AND p.mes = $3`,
      [idNegocio, anio, numero],
    );
    if (cabeceras.length === 0) {
      // Un periodo cerrado siempre tiene su foto (D13): si falta, es un bug.
      throw new Error(`El mes ${mes} está cerrado y no tiene foto.`);
    }
    const filas = await m.query<
      {
        id_producto: number;
        codigo: string;
        nombre: string;
        id_linea: number;
        unidades: string;
        venta_neta: string;
        costo_venta: string;
        perdida_inventario: string;
        margen_contribucion: string;
        gasto_asignado: string;
        utilidad_neta: string;
      }[]
    >(
      `SELECT r.id_producto, pr.codigo, pr.nombre, r.id_linea, r.unidades, r.venta_neta, r.costo_venta,
              r.perdida_inventario, r.margen_contribucion, r.gasto_asignado, r.utilidad_neta
         FROM resultado_mensual_producto r
         JOIN periodo p ON p.id_periodo = r.id_periodo
         JOIN producto pr ON pr.id_producto = r.id_producto AND pr.id_negocio = r.id_negocio
        WHERE r.id_negocio = $1 AND p.anio = $2 AND p.mes = $3`,
      [idNegocio, anio, numero],
    );
    const productos: FilaDeProducto[] = filas.map((f) => ({
      idProducto: f.id_producto,
      codigo: f.codigo,
      nombre: f.nombre,
      idLinea: f.id_linea,
      unidades: new Decimal(f.unidades),
      ventaNeta: new Decimal(f.venta_neta),
      costoVenta: new Decimal(f.costo_venta),
      perdidaInventario: new Decimal(f.perdida_inventario),
      margenContribucion: new Decimal(f.margen_contribucion),
      gastoAsignado: new Decimal(f.gasto_asignado),
      utilidadNeta: new Decimal(f.utilidad_neta),
    }));
    const [cabecera] = cabeceras;
    return {
      mes,
      estado: 'CERRADO',
      criterio: cabecera.criterio_prorrateo,
      avisos: [],
      armado: armarEstadoResultados({
        productos,
        nombresDeLineas: await this.nombresDeLineas(m, idNegocio, productos),
        gastoTotal: new Decimal(cabecera.gasto_total),
        gastoSinAsignar: new Decimal(cabecera.gasto_sin_asignar),
      }),
    };
  }

  /** El mes abierto en vivo, con el criterio y los porcentajes vigentes (decisión 175). */
  private async preliminar(
    m: EntityManager,
    idNegocio: number,
    mes: string,
  ): Promise<EstadoDelMes> {
    const r = await this.resultados.calcular(idNegocio, mes, m, {
      tolerarProrrateoIncompleto: true,
    });
    const ids = r.productos.map((p) => p.idProducto);
    const datos =
      ids.length === 0
        ? []
        : await m.query<
            { id_producto: number; codigo: string; nombre: string }[]
          >(
            `SELECT id_producto, codigo, nombre FROM producto
              WHERE id_negocio = $1 AND id_producto = ANY($2::int[])`,
            [idNegocio, ids],
          );
    const deProducto = new Map(datos.map((d) => [d.id_producto, d]));
    const productos: FilaDeProducto[] = r.productos.map((p) => ({
      ...p,
      codigo: deProducto.get(p.idProducto)!.codigo,
      nombre: deProducto.get(p.idProducto)!.nombre,
    }));
    const avisos: string[] = [];
    if (r.prorrateoIncompleto) avisos.push(AVISO_PRORRATEO);
    if (!r.cuadre.cuadra) avisos.push(AVISO_CUADRE);
    return {
      mes,
      estado: 'PRELIMINAR',
      criterio: r.criterio,
      avisos,
      armado: armarEstadoResultados({
        productos,
        nombresDeLineas: await this.nombresDeLineas(m, idNegocio, productos),
        gastoTotal: r.gastoTotal,
        gastoSinAsignar: r.gastoSinAsignar,
      }),
    };
  }

  private async nombresDeLineas(
    m: EntityManager,
    idNegocio: number,
    productos: readonly FilaDeProducto[],
  ): Promise<Map<number, string>> {
    const ids = [...new Set(productos.map((p) => p.idLinea))];
    if (ids.length === 0) return new Map();
    const lineas = await m.query<{ id_linea: number; nombre: string }[]>(
      `SELECT id_linea, nombre FROM linea
        WHERE id_negocio = $1 AND id_linea = ANY($2::int[])`,
      [idNegocio, ids],
    );
    return new Map(lineas.map((l) => [l.id_linea, l.nombre]));
  }

  private valores(v: {
    unidades: Decimal;
    ventaNeta: Decimal;
    costoVenta: Decimal;
    perdidaInventario: Decimal;
    margenContribucion: Decimal;
    mcPorcentaje: Decimal | null;
    gastoAsignado: Decimal;
    utilidadNeta: Decimal;
    resultado: 'GANA' | 'PIERDE' | 'NEUTRO';
  }) {
    return {
      unidades: aCantidad(v.unidades),
      ventaNeta: monto(v.ventaNeta),
      costoVenta: monto(v.costoVenta),
      perdidaInventario: monto(v.perdidaInventario),
      margenContribucion: monto(v.margenContribucion),
      mcPorcentaje: porcentaje(v.mcPorcentaje),
      gastoAsignado: monto(v.gastoAsignado),
      utilidadNeta: monto(v.utilidadNeta),
      resultado: v.resultado,
    };
  }

  private productoDto(p: ResultadoProducto): ProductoResultadoDto {
    return {
      idProducto: p.idProducto,
      codigo: p.codigo,
      nombre: p.nombre,
      idLinea: p.idLinea,
      linea: p.nombreLinea,
      ...this.valores(p),
    };
  }

  private lineaDto(l: ResultadoLinea): LineaResultadoDto {
    return {
      idLinea: l.idLinea,
      nombre: l.nombre,
      cantidadProductos: l.cantidadProductos,
      ...this.valores(l),
    };
  }

  private totalesDto({ totales: t }: EstadoArmado): TotalesResultadoDto {
    return {
      ...this.valores(t),
      gastoTotal: monto(t.gastoTotal),
      gastoSinAsignar: monto(t.gastoSinAsignar),
      resultadoNegocio: monto(t.resultadoNegocio),
    };
  }
}
