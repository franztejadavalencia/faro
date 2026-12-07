import { BadRequestException, Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { EntityManager } from 'typeorm';
import {
  CuadreDelMes,
  CuadreService,
} from '@contabilidad/services/cuadre.service';
import type { CriterioProrrateo } from '@plataforma/constants/plataforma.constants';
import {
  errorDeProrrateo,
  PorcentajeVigente,
  prorratear,
} from '../utils/prorrateo';

const CERO = new Decimal(0);

/** El estado de resultados de un producto en el mes (spec §5.3 a §5.5). */
export interface ResultadoDeProducto {
  idProducto: number;
  idLinea: number;
  unidades: Decimal;
  ventaNeta: Decimal;
  costoVenta: Decimal;
  perdidaInventario: Decimal;
  margenContribucion: Decimal;
  gastoAsignado: Decimal;
  utilidadNeta: Decimal;
}

export interface ResultadoDelMes {
  mes: string;
  criterio: CriterioProrrateo;
  /** Solo con `MANUAL_LINEA`: los porcentajes vigentes usados (decisión 175). */
  porcentajes: PorcentajeVigente[] | null;
  gastoTotal: Decimal;
  gastoSinAsignar: Decimal;
  productos: ResultadoDeProducto[];
  cuadre: CuadreDelMes;
  /**
   * Solo con `tolerarProrrateoIncompleto`: por qué `MANUAL_LINEA` no se pudo repartir (todo G
   * quedó sin asignar). `null` si el prorrateo se hizo.
   */
  prorrateoIncompleto: string | null;
}

export interface OpcionesDeCalculo {
  /**
   * La vista preliminar (D14) no lanza si `MANUAL_LINEA` no suma 100: deja todo G sin asignar y
   * lo informa. El cierre no la usa y sigue rechazando (decisión 143).
   */
  tolerarProrrateoIncompleto?: boolean;
}

/**
 * El estado de resultados de un mes **sin escribir nada** (D13; decisiones 175, 213, 216 y 217):
 * los valores por producto y G salen del cuadre (D12), las unidades de las ventas del mes, y el
 * prorrateo con el criterio y los porcentajes vigentes. Lo usan el cierre (dentro de su
 * transacción, con el periodo bloqueado) y la vista preliminar de D14.
 */
@Injectable()
export class ResultadoMensualService {
  constructor(private readonly cuadres: CuadreService) {}

  async calcular(
    idNegocio: number,
    mes: string,
    manager: EntityManager,
    opciones: OpcionesDeCalculo = {},
  ): Promise<ResultadoDelMes> {
    const cuadre = await this.cuadres.delMes(idNegocio, mes, manager);
    // Las unidades vendidas: ventas del mes no anuladas (una venta se anula en su mismo mes, 55).
    const unidades = await manager.query<
      { id_producto: number; unidades: string }[]
    >(
      `SELECT d.id_producto, sum(d.cantidad) AS unidades
         FROM venta_detalle d JOIN venta v ON v.id_venta = d.id_venta
        WHERE v.id_negocio = $1 AND v.fecha BETWEEN $2 AND $3 AND NOT v.anulado
        GROUP BY d.id_producto`,
      [idNegocio, cuadre.desde, cuadre.hasta],
    );
    const [{ criterio_prorrateo: criterio }] = await manager.query<
      { criterio_prorrateo: CriterioProrrateo }[]
    >('SELECT criterio_prorrateo FROM negocio WHERE id_negocio = $1', [
      idNegocio,
    ]);
    const porcentajes =
      criterio === 'MANUAL_LINEA'
        ? (
            await manager.query<{ id_linea: number; porcentaje: string }[]>(
              `SELECT id_linea, porcentaje FROM prorrateo_linea
                WHERE id_negocio = $1 AND id_estado = 1 ORDER BY id_linea`,
              [idNegocio],
            )
          ).map((p) => ({
            idLinea: p.id_linea,
            porcentaje: new Decimal(p.porcentaje),
          }))
        : null;
    const error = errorDeProrrateo(criterio, porcentajes ?? []);
    if (error && !opciones.tolerarProrrateoIncompleto) {
      throw new BadRequestException(error);
    }

    // Los productos con movimientos de resultados o con unidades vendidas (un regalo de VN 0).
    const unidadesDe = new Map(
      unidades.map((u) => [u.id_producto, new Decimal(u.unidades)]),
    );
    const delCuadre = new Map(cuadre.porProducto.map((p) => [p.idProducto, p]));
    const ids = [...new Set([...delCuadre.keys(), ...unidadesDe.keys()])].sort(
      (x, y) => x - y,
    );
    const lineas =
      ids.length === 0
        ? []
        : await manager.query<{ id_producto: number; id_linea: number }[]>(
            `SELECT id_producto, id_linea FROM producto
              WHERE id_negocio = $1 AND id_producto = ANY($2::int[])`,
            [idNegocio, ids],
          );
    const lineaDe = new Map(lineas.map((l) => [l.id_producto, l.id_linea]));
    const base = ids.map((idProducto) => {
      const c = delCuadre.get(idProducto);
      return {
        idProducto,
        idLinea: lineaDe.get(idProducto)!,
        unidades: unidadesDe.get(idProducto) ?? CERO,
        ventaNeta: c?.ventaNeta ?? CERO,
        costoVenta: c?.costoVenta ?? CERO,
        perdidaInventario: c?.perdidaInventario ?? CERO,
        margenContribucion: c?.margenContribucion ?? CERO,
      };
    });
    const { asignado, sinAsignar } = error
      ? {
          asignado: new Map(base.map((p) => [p.idProducto, CERO])),
          sinAsignar: cuadre.gastos,
        }
      : prorratear({
          gasto: cuadre.gastos,
          criterio,
          productos: base,
          porcentajes: porcentajes ?? [],
        });
    return {
      mes,
      criterio,
      porcentajes,
      gastoTotal: cuadre.gastos,
      gastoSinAsignar: sinAsignar,
      productos: base.map((p) => {
        const gastoAsignado = asignado.get(p.idProducto)!;
        return {
          ...p,
          gastoAsignado,
          utilidadNeta: p.margenContribucion.minus(gastoAsignado),
        };
      }),
      cuadre,
      prorrateoIncompleto: error,
    };
  }
}
