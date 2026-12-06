import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { validateDateRange } from '@common/utils/date.utils';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Producto } from '@catalogo/entities/producto.entity';
import { aMonto, datosDePagina } from '@catalogo/utils/numeros';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { TipoAsiento } from '../constants/asiento.constants';
import {
  AsientoDelDiarioDto,
  CuentaDelPlanDto,
  DiarioDto,
  FiltroDiarioDto,
  FiltroMayorDto,
  MayorDto,
} from '../dto/libro.dto';
import { Cuenta } from '../entities/cuenta.entity';
import { acumulaDesde, esDeResultados, signoDe } from '../utils/mes-contable';
import {
  COLUMNAS_DOCUMENTO,
  documentoDe,
  enLecturaConsistente,
  FilaConDocumento,
  JOIN_DOCUMENTO,
  resolverMes,
} from './mes-consulta';

interface FilaAsiento extends FilaConDocumento {
  id_asiento: number;
  numero: number;
  fecha: string;
  glosa: string;
  tipo: TipoAsiento;
  id_asiento_revertido: number | null;
  numero_revertido: number | null;
}

interface FilaLinea {
  id_asiento: number;
  id_cuenta: number;
  codigo_cuenta: string;
  nombre_cuenta: string;
  id_producto: number | null;
  codigo_producto: string | null;
  nombre_producto: string | null;
  debe: string;
  haber: string;
}

interface FilaMayor extends FilaConDocumento {
  id_asiento_detalle: number;
  id_asiento: number;
  numero: number;
  fecha: string;
  glosa: string;
  id_producto: number | null;
  codigo_producto: string | null;
  nombre_producto: string | null;
  debe: string;
  haber: string;
  acumulado: string;
  anio: number;
}

const producto = (f: {
  id_producto: number | null;
  codigo_producto: string | null;
  nombre_producto: string | null;
}) =>
  f.id_producto === null
    ? null
    : {
        idProducto: f.id_producto,
        codigo: f.codigo_producto!,
        nombre: f.nombre_producto!,
      };

/**
 * Plan de cuentas, libro diario y libro mayor (spec §4.8, D12; decisiones 213 a 215). Solo lee,
 * con SQL que recibe el `idNegocio` del contexto (`architecture.md` §6).
 */
@Injectable()
export class LibroService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
  ) {}

  /** Las cuentas en orden de código; la agrupadora (con subcuentas) no recibe movimientos. */
  async planCuentas(): Promise<CuentaDelPlanDto[]> {
    const cuentas = await this.negocios
      .para(Cuenta)
      .find({ order: { codigo: 'ASC' } });
    const padres = new Set(cuentas.map((c) => c.idCuentaPadre));
    return cuentas.map((c) => this.aCuentaDto(c, padres.has(c.idCuenta)));
  }

  /**
   * Libro diario del mes (decisión 215), en orden `(fecha, numero)` y paginado por asiento, con
   * sus líneas; el `resumen` es del mes entero (con el filtro de tipo).
   */
  diario(filtro: FiltroDiarioDto): Promise<DiarioDto> {
    return enLecturaConsistente(this.dataSource, (m) =>
      this.diarioEn(m, filtro),
    );
  }

  private async diarioEn(
    m: EntityManager,
    filtro: FiltroDiarioDto,
  ): Promise<DiarioDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const { mes, desde, hasta } = await resolverMes(
      m,
      idNegocio,
      this.reloj.hoy(),
      filtro.mes,
    );
    const parametros: unknown[] = [idNegocio, desde, hasta];
    let condicion = 'a.id_negocio = $1 AND a.fecha BETWEEN $2 AND $3';
    if (filtro.tipo) {
      parametros.push(filtro.tipo);
      condicion += ` AND a.tipo = $${parametros.length}`;
    }
    const [resumen] = await m.query<
      { cantidad: string; debe: string | null; haber: string | null }[]
    >(
      `SELECT (SELECT count(*) FROM asiento a WHERE ${condicion}) AS cantidad,
              sum(d.debe) AS debe, sum(d.haber) AS haber
         FROM asiento a JOIN asiento_detalle d ON d.id_asiento = a.id_asiento
        WHERE ${condicion}`,
      parametros,
    );
    const asientos = await m.query<FilaAsiento[]>(
      `SELECT a.id_asiento, a.numero, a.fecha::text AS fecha, a.glosa, a.tipo,
              a.id_asiento_revertido, r.numero AS numero_revertido, ${COLUMNAS_DOCUMENTO}
         FROM asiento a
         LEFT JOIN asiento r ON r.id_asiento = a.id_asiento_revertido ${JOIN_DOCUMENTO}
        WHERE ${condicion}
        ORDER BY a.fecha, a.numero
        LIMIT ${tamano} OFFSET ${saltar}`,
      parametros,
    );
    const lineas =
      asientos.length === 0
        ? []
        : await m.query<FilaLinea[]>(
            `SELECT d.id_asiento, d.id_cuenta, c.codigo AS codigo_cuenta,
                    c.nombre AS nombre_cuenta, d.id_producto, p.codigo AS codigo_producto,
                    p.nombre AS nombre_producto, d.debe, d.haber
               FROM asiento_detalle d
               JOIN cuenta c ON c.id_cuenta = d.id_cuenta
               LEFT JOIN producto p ON p.id_producto = d.id_producto
              WHERE d.id_negocio = $1 AND d.id_asiento = ANY($2::int[])
              ORDER BY d.id_asiento_detalle`,
            [idNegocio, asientos.map((a) => a.id_asiento)],
          );
    const items: AsientoDelDiarioDto[] = asientos.map((a) => ({
      idAsiento: a.id_asiento,
      numero: a.numero,
      fecha: a.fecha,
      glosa: a.glosa,
      tipo: a.tipo,
      documento: documentoDe(a),
      asientoRevertido:
        a.id_asiento_revertido === null
          ? null
          : { idAsiento: a.id_asiento_revertido, numero: a.numero_revertido! },
      lineas: lineas
        .filter((l) => l.id_asiento === a.id_asiento)
        .map((l) => ({
          cuenta: {
            idCuenta: l.id_cuenta,
            codigo: l.codigo_cuenta,
            nombre: l.nombre_cuenta,
          },
          producto: producto(l),
          debe: aMonto(new Decimal(l.debe)),
          haber: aMonto(new Decimal(l.haber)),
        })),
    }));
    return {
      mes,
      items,
      total: Number(resumen.cantidad),
      pagina,
      tamano,
      resumen: {
        cantidadAsientos: Number(resumen.cantidad),
        totalDebe: aMonto(new Decimal(resumen.debe ?? 0)),
        totalHaber: aMonto(new Decimal(resumen.haber ?? 0)),
      },
    };
  }

  /**
   * Libro mayor de una cuenta (o el auxiliar de un producto) en un rango, con el saldo anterior y
   * el acumulado de cada movimiento en el sentido de su naturaleza (decisión 214): las cuentas de
   * balance acumulan desde siempre; las de resultados desde el 1 de enero, y si el rango cruza un
   * año, el acumulado se reinicia ese día (`PARTITION BY` la gestión).
   */
  mayor(filtro: FiltroMayorDto): Promise<MayorDto> {
    return enLecturaConsistente(this.dataSource, (m) =>
      this.mayorEn(m, filtro),
    );
  }

  private async mayorEn(
    m: EntityManager,
    filtro: FiltroMayorDto,
  ): Promise<MayorDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const cuenta = await this.negocios
      .para(Cuenta, m)
      .findOne({ where: { idCuenta: filtro.idCuenta } });
    if (!cuenta) throw new NotFoundException('No se encontró la cuenta.');
    let delProducto: {
      idProducto: number;
      codigo: string;
      nombre: string;
    } | null = null;
    if (filtro.idProducto !== undefined) {
      if (!cuenta.usaAuxiliarProducto) {
        throw new BadRequestException(
          `La cuenta ${cuenta.codigo} no lleva auxiliar por producto.`,
        );
      }
      const p = await this.negocios
        .para(Producto, m)
        .findOne({ where: { idProducto: filtro.idProducto } });
      if (!p) throw new NotFoundException('No se encontró el producto.');
      delProducto = {
        idProducto: p.idProducto,
        codigo: p.codigo,
        nombre: p.nombre,
      };
    }
    const hoy = this.reloj.hoy();
    const desde = filtro.desde ?? primerDiaDelMes(hoy);
    const hasta = filtro.hasta ?? hoy;
    validateDateRange(desde, hasta, 'desde', 'hasta');

    const signo = signoDe(cuenta.naturaleza);
    const resultados = esDeResultados(cuenta.tipo);
    // Las líneas de la cuenta (y del producto), con su fecha.
    const base: unknown[] = [idNegocio, cuenta.idCuenta];
    let delaCuenta = 'd.id_negocio = $1 AND d.id_cuenta = $2';
    if (delProducto) {
      base.push(delProducto.idProducto);
      delaCuenta += ` AND d.id_producto = $${base.length}`;
    }
    const sumaEntre = async (
      inicio: string | null,
      fin: string,
      incluyeFin: boolean,
    ) => {
      const parametros = [...base, fin];
      let condicion = `${delaCuenta} AND a.fecha ${incluyeFin ? '<=' : '<'} $${parametros.length}`;
      if (inicio !== null) {
        parametros.push(inicio);
        condicion += ` AND a.fecha >= $${parametros.length}`;
      }
      const [fila] = await m.query<{ neto: string | null }[]>(
        `SELECT sum(d.debe - d.haber) AS neto
           FROM asiento_detalle d JOIN asiento a ON a.id_asiento = d.id_asiento
          WHERE ${condicion}`,
        parametros,
      );
      return new Decimal(fila.neto ?? 0).times(signo);
    };
    const saldoAnterior = await sumaEntre(
      acumulaDesde(cuenta.tipo, desde),
      desde,
      false,
    );
    const saldoFinal = await sumaEntre(
      acumulaDesde(cuenta.tipo, hasta),
      hasta,
      true,
    );

    const parametros = [...base, desde, hasta];
    const enRango = `${delaCuenta} AND a.fecha BETWEEN $${base.length + 1} AND $${base.length + 2}`;
    const [conteo] = await m.query<
      { cantidad: string; debe: string | null; haber: string | null }[]
    >(
      `SELECT count(*) AS cantidad, sum(d.debe) AS debe, sum(d.haber) AS haber
         FROM asiento_detalle d JOIN asiento a ON a.id_asiento = d.id_asiento
        WHERE ${enRango}`,
      parametros,
    );
    const filas = await m.query<FilaMayor[]>(
      `SELECT * FROM (
         SELECT d.id_asiento_detalle, a.id_asiento, a.numero, a.fecha::text AS fecha, a.glosa,
                d.id_producto, p.codigo AS codigo_producto, p.nombre AS nombre_producto,
                d.debe, d.haber, date_part('year', a.fecha)::int AS anio, ${COLUMNAS_DOCUMENTO},
                sum(d.debe - d.haber) OVER (
                  PARTITION BY ${resultados ? "date_part('year', a.fecha)" : '0'}
                  ORDER BY a.fecha, a.numero, d.id_asiento_detalle
                ) AS acumulado
           FROM asiento_detalle d
           JOIN asiento a ON a.id_asiento = d.id_asiento
           LEFT JOIN producto p ON p.id_producto = d.id_producto ${JOIN_DOCUMENTO}
          WHERE ${enRango}
       ) m
       ORDER BY m.fecha, m.numero, m.id_asiento_detalle
       LIMIT ${tamano} OFFSET ${saltar}`,
      parametros,
    );
    const anioDesde = Number(desde.slice(0, 4));
    const esAgrupadora = await this.negocios
      .para(Cuenta, m)
      .exists({ where: { idCuentaPadre: cuenta.idCuenta } });
    return {
      cuenta: this.aCuentaDto(cuenta, esAgrupadora),
      producto: delProducto,
      desde,
      hasta,
      saldoAnterior: aMonto(saldoAnterior),
      items: filas.map((f) => {
        // En una cuenta de resultados, el saldo anterior solo cuenta en la gestión de `desde`.
        const arrastre =
          !resultados || f.anio === anioDesde ? saldoAnterior : new Decimal(0);
        return {
          idAsientoDetalle: f.id_asiento_detalle,
          idAsiento: f.id_asiento,
          numero: f.numero,
          fecha: f.fecha,
          glosa: f.glosa,
          documento: documentoDe(f),
          producto: producto(f),
          debe: aMonto(new Decimal(f.debe)),
          haber: aMonto(new Decimal(f.haber)),
          saldo: aMonto(arrastre.plus(new Decimal(f.acumulado).times(signo))),
        };
      }),
      total: Number(conteo.cantidad),
      pagina,
      tamano,
      totales: {
        debe: aMonto(new Decimal(conteo.debe ?? 0)),
        haber: aMonto(new Decimal(conteo.haber ?? 0)),
        saldoFinal: aMonto(saldoFinal),
      },
    };
  }

  private aCuentaDto(cuenta: Cuenta, esAgrupadora: boolean): CuentaDelPlanDto {
    return {
      idCuenta: cuenta.idCuenta,
      codigo: cuenta.codigo,
      nombre: cuenta.nombre,
      tipo: cuenta.tipo,
      naturaleza: cuenta.naturaleza,
      usaAuxiliarProducto: cuenta.usaAuxiliarProducto,
      idCuentaPadre: cuenta.idCuentaPadre,
      esAgrupadora,
    };
  }
}
