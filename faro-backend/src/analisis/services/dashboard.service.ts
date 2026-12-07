import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { aCantidad, aMonto } from '@catalogo/utils/numeros';
import {
  enLecturaConsistente,
  resolverMes,
} from '@contabilidad/services/mes-consulta';
import { Negocio } from '@plataforma/entities/negocio.entity';
import type { CodigoRegimen } from '@plataforma/constants/plataforma.constants';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import {
  DashboardDto,
  FiltroDashboardDto,
  MESES_DASHBOARD_POR_DEFECTO,
  MesDelDashboardDto,
  VariacionDto,
} from '../dto/analisis.dto';
import {
  huboCambioDeRegimen,
  mesesDe,
  regimenDelMes,
  RegimenDelHistorial,
  sumarMeses,
  Variacion,
  variacionDelMes,
} from '../utils/serie-mensual';
import { EstadoResultadosService } from './estado-resultados.service';

const porcentaje = (v: Variacion): VariacionDto => ({
  absoluta: aMonto(v.absoluta),
  porcentaje: v.porcentaje === null ? null : aMonto(v.porcentaje),
});

/**
 * Evolución mensual del negocio (spec §4.10, D15): los totales de cada mes de la serie (la foto si
 * está cerrado, la vista preliminar si no), su variación contra el mes anterior y la marca del
 * cambio de régimen. Solo lee, y **toda la serie en una sola instantánea** (`enLecturaConsistente`,
 * revisión de D14): el estado de cada periodo, cada mes y el historial de régimen.
 */
@Injectable()
export class DashboardService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly estados: EstadoResultadosService,
  ) {}

  consultar(filtro: FiltroDashboardDto): Promise<DashboardDto> {
    return enLecturaConsistente(this.dataSource, (m) =>
      this.consultarEn(m, filtro),
    );
  }

  private async consultarEn(
    m: EntityManager,
    filtro: FiltroDashboardDto,
  ): Promise<DashboardDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { mes: hasta } = await resolverMes(
      m,
      idNegocio,
      this.reloj.hoy(),
      filtro.hasta,
    );
    const negocio = await m
      .getRepository(Negocio)
      .findOneByOrFail({ idNegocio });
    const inicio = negocio.fechaInicio.slice(0, 7);
    const cuantos = filtro.meses ?? MESES_DASHBOARD_POR_DEFECTO;
    const pedido = sumarMeses(hasta, -(cuantos - 1));
    const desde = pedido < inicio ? inicio : pedido;
    const historial = await this.historialDeRegimen(m, idNegocio);

    // Un mes más atrás (si existe) solo para la variación del primero (A1): no sale en la serie.
    // Se lee de uno en uno: todos comparten la conexión de la instantánea.
    const anterior =
      desde > inicio
        ? await this.estados.delMes(m, idNegocio, sumarMeses(desde, -1))
        : null;
    let previo = anterior?.armado.totales ?? null;
    const meses: MesDelDashboardDto[] = [];
    for (const mes of mesesDe(desde, hasta)) {
      const e = await this.estados.delMes(m, idNegocio, mes);
      const t = e.armado.totales;
      const regimen = regimenDelMes(historial, mes);
      const variacion = previo ? variacionDelMes(t, previo) : null;
      meses.push({
        mes,
        estado: e.estado,
        avisos: e.avisos,
        regimen: regimen
          ? { codigo: regimen.codigo, nombre: regimen.nombre }
          : null,
        cambioDeRegimen: huboCambioDeRegimen(historial, mes, inicio),
        unidades: aCantidad(t.unidades),
        ventaNeta: aMonto(t.ventaNeta),
        costoVenta: aMonto(t.costoVenta),
        margenContribucion: aMonto(t.margenContribucion),
        mcPorcentaje: t.mcPorcentaje === null ? null : aMonto(t.mcPorcentaje),
        gastoTotal: aMonto(t.gastoTotal),
        gastoSinAsignar: aMonto(t.gastoSinAsignar),
        utilidadNeta: aMonto(t.utilidadNeta),
        resultadoNegocio: aMonto(t.resultadoNegocio),
        variacion: variacion && {
          ventaNeta: porcentaje(variacion.ventaNeta),
          margenContribucion: porcentaje(variacion.margenContribucion),
          resultadoNegocio: porcentaje(variacion.resultadoNegocio),
        },
      });
      previo = t;
    }
    return { desde, hasta, meses };
  }

  /** El historial de régimen del negocio, dentro de la instantánea (no por `RegimenService`). */
  private async historialDeRegimen(
    m: EntityManager,
    idNegocio: number,
  ): Promise<RegimenDelHistorial[]> {
    const filas = await m.query<
      { fecha_desde: string; codigo: CodigoRegimen; nombre: string }[]
    >(
      `SELECT nr.fecha_desde::text AS fecha_desde, r.codigo, r.nombre
         FROM negocio_regimen nr JOIN regimen_tributario r ON r.id_regimen = nr.id_regimen
        WHERE nr.id_negocio = $1 AND nr.id_estado = 1
        ORDER BY nr.fecha_desde`,
      [idNegocio],
    );
    return filas.map((f) => ({
      fechaDesde: f.fecha_desde,
      codigo: f.codigo,
      nombre: f.nombre,
    }));
  }
}
