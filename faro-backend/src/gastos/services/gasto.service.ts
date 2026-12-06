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
import {
  exigirReenvio,
  registrarConClave,
} from '@common/utils/envio-con-clave';
import { comoRepetido } from '@common/utils/envio-repetido.util';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { aMonto, datosDePagina } from '@catalogo/utils/numeros';
import { AsientoService } from '@contabilidad/services/asiento.service';
import { tasasDelDocumento } from '@contabilidad/utils/impuestos';
import { RegimenTributario } from '@plataforma/entities/regimen-tributario.entity';
import { CorrelativoService } from '@plataforma/services/correlativo.service';
import { PeriodoService } from '@plataforma/services/periodo.service';
import { RegimenService } from '@plataforma/services/regimen.service';
import { SucursalService } from '@plataforma/services/sucursal.service';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import {
  conUsuarioAnulacion,
  UsuarioAnulacion,
} from '@seguridad/utils/usuario-anulacion';
import {
  CopiarRecurrentesDto,
  CrearGastoDto,
  FiltroGastosDto,
  FiltroRecurrentesDto,
  GastoDto,
  GastoRecurrenteDto,
  PaginaGastosDto,
  ResultadoCopiaDto,
} from '../dto/gasto.dto';
import { CategoriaGasto } from '../entities/categoria-gasto.entity';
import { Gasto } from '../entities/gasto.entity';
import {
  armarGasto,
  construidoDeGasto,
  errorDeOrigen,
  mesAnterior,
} from '../utils/gasto';

/** Lo que el alta y la copia le pasan al núcleo común. */
interface GastoARegistrar {
  fecha: string;
  idCategoriaGasto: number;
  descripcion: string;
  bruto: Decimal;
  conFactura: boolean;
  numeroFactura: string | null;
  medioPago: MedioPago;
  esRecurrente: boolean;
  idGastoOrigen: number | null;
  claveEnvio: string | null;
}

/**
 * Gastos indirectos (spec §4.7, §5.1, §5.2 y §5.9; decisiones 15, 55, 119, 189 a 191 y 210 a 212).
 * Sigue el molde de los ajustes (D8) sin lo de stock: un gasto no mueve existencias, no tiene regla
 * de orden y se anula con su misma fecha. Lo propio es la **copia de los recurrentes** del mes
 * anterior, en dos pasos (decisiones 210 y 211).
 */
@Injectable()
export class GastoService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly periodos: PeriodoService,
    private readonly regimenes: RegimenService,
    private readonly sucursales: SucursalService,
    private readonly correlativos: CorrelativoService,
    private readonly asientos: AsientoService,
    private readonly bitacora: BitacoraService,
  ) {}

  /** Registra un gasto con su asiento. Con `claveEnvio`, un reenvío devuelve el guardado (212). */
  async registrar(dto: CrearGastoDto): Promise<GastoDto> {
    const { id, repetido } = await registrarConClave({
      claveEnvio: dto.claveEnvio,
      restriccion: 'uq_gasto_clave_envio',
      buscar: (clave) => this.gastoDeLaClave(clave),
      registrar: () =>
        this.dataSource.transaction((manager) =>
          this.registrarEn(manager, {
            fecha: dto.fecha,
            idCategoriaGasto: dto.idCategoriaGasto,
            descripcion: dto.descripcion,
            bruto: new Decimal(dto.monto),
            conFactura: dto.conFactura,
            numeroFactura: dto.numeroFactura ?? null,
            medioPago: dto.medioPago,
            esRecurrente: dto.esRecurrente ?? false,
            idGastoOrigen: null,
            claveEnvio: dto.claveEnvio ?? null,
          }),
        ),
    });
    const gasto = await this.obtener(id);
    return repetido ? comoRepetido(gasto) : gasto;
  }

  /** El gasto de la clave si lo registró el mismo usuario; 400 si es de otro (decisión 209). */
  private async gastoDeLaClave(claveEnvio: string): Promise<number | null> {
    const gasto = await this.negocios
      .para(Gasto)
      .findOne({ where: { claveEnvio } });
    if (!gasto) return null;
    exigirReenvio(
      gasto,
      this.contexto.obtenerIdUsuario(),
      true,
      'La clave de envío ya se usó en otro gasto.',
    );
    return gasto.idGasto;
  }

  /**
   * El núcleo del alta y de la copia, en la transacción de quien llama (§9 y el molde de D8): el
   * periodo y el régimen de la fecha, la categoría, el desglose, el correlativo, la cabecera y el
   * asiento.
   */
  private async registrarEn(
    manager: EntityManager,
    pedido: GastoARegistrar,
  ): Promise<number> {
    if (!pedido.bruto.gt(0)) {
      throw new BadRequestException('El monto del gasto debe ser mayor que 0.');
    }
    if (!pedido.conFactura && pedido.numeroFactura !== null) {
      throw new BadRequestException(
        'El número de factura solo va en un gasto con factura.',
      );
    }
    // Pasos 0 y 1: negocio y periodo FOR SHARE; el régimen de la fecha (decisiones 15 y 190).
    await this.periodos.asegurarAbierto(manager, pedido.fecha);
    const { regimen } = await this.regimenes.vigenteEn(pedido.fecha, manager);
    if (pedido.conFactura && !regimen!.factura) {
      throw new BadRequestException(
        `El régimen ${regimen!.nombre} no tiene crédito fiscal: registre el gasto sin factura.`,
      );
    }
    const categoria = await this.negocios
      .para(CategoriaGasto, manager)
      .requireActiveEntity(
        { idCategoriaGasto: pedido.idCategoriaGasto },
        'la categoría de gasto',
      );
    const desglose = armarGasto(
      pedido.bruto,
      tasasDelDocumento('GASTO', regimen!, pedido.conFactura),
    );

    // Paso 3: correlativo y cabecera.
    const { idSucursal } = await this.sucursales.principal(manager);
    const numero = await this.correlativos.siguiente(manager, 'GASTO');
    const cabeceras = manager.getRepository(Gasto);
    const gasto = await cabeceras.save(
      cabeceras.create({
        idSucursal,
        numero,
        fecha: pedido.fecha,
        idCategoriaGasto: categoria.idCategoriaGasto,
        descripcion: pedido.descripcion,
        idRegimen: regimen!.idRegimen,
        conFactura: pedido.conFactura,
        numeroFactura: pedido.numeroFactura,
        medioPago: pedido.medioPago,
        claveEnvio: pedido.claveEnvio,
        ...desglose,
        esRecurrente: pedido.esRecurrente,
        idGastoOrigen: pedido.idGastoOrigen,
      }),
    );

    // Paso 5: el asiento (un gasto siempre vale más que 0).
    await this.asientos.registrar(manager, {
      origen: { tipo: 'GASTO', id: gasto.idGasto },
      fecha: pedido.fecha,
      construido: construidoDeGasto({
        numero,
        descripcion: pedido.descripcion,
        medioPago: pedido.medioPago,
        idCuentaGasto: categoria.idCuenta,
        ...desglose,
      }),
    });
    return gasto.idGasto;
  }

  /**
   * Los recurrentes vigentes del mes anterior al de `fecha` (por defecto, hoy), cada uno con su
   * copia vigente si ya se copió (decisión 210): la lista para elegir y corregir montos.
   */
  async recurrentes(
    filtro: FiltroRecurrentesDto,
  ): Promise<GastoRecurrenteDto[]> {
    const { desde, hasta } = mesAnterior(filtro.fecha ?? this.reloj.hoy());
    const origenes = await this.consulta()
      .andWhere('g.fecha BETWEEN :desde AND :hasta', { desde, hasta })
      .andWhere('g.esRecurrente = true')
      .andWhere('g.anulado = false')
      .orderBy('g.fecha', 'ASC')
      .addOrderBy('g.numero', 'ASC')
      .getMany();
    const copias = await this.copiasVigentes(origenes.map((g) => g.idGasto));
    const usuarios = await conUsuarioAnulacion(this.negocios, origenes);
    return origenes.map((g) => {
      const copia = copias.get(g.idGasto);
      return {
        ...this.aDto(g, usuarios),
        yaCopiado: copia !== undefined,
        copia: copia
          ? {
              idGasto: copia.idGasto,
              numero: copia.numero,
              fecha: copia.fecha,
              bruto: aMonto(copia.bruto),
            }
          : null,
      };
    });
  }

  /**
   * Copia los recurrentes elegidos con una sola fecha (decisiones 210 y 211), en una transacción:
   * periodo y régimen de `fecha` → los orígenes `FOR UPDATE` en orden de id (dos copias a la vez se
   * ponen en fila) → cada uno, si no tiene una copia vigente, con su número y su asiento. Lo ya
   * copiado no se duplica: vuelve en `yaCopiados`. `uq_gasto_origen` es la última barrera.
   */
  async copiarRecurrentes(
    dto: CopiarRecurrentesDto,
  ): Promise<ResultadoCopiaDto> {
    const ids = dto.gastos.map((g) => g.idGastoOrigen);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Un gasto va una sola vez en la copia.');
    }
    const { copiados, yaCopiados } = await this.dataSource.transaction(
      async (manager) => {
        await this.periodos.asegurarAbierto(manager, dto.fecha);
        const { regimen } = await this.regimenes.vigenteEn(dto.fecha, manager);
        const origenes = await this.negocios.para(Gasto, manager).find({
          where: { idGasto: In(ids) },
          order: { idGasto: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });
        const origenDe = new Map(origenes.map((g) => [g.idGasto, g]));
        const faltante = ids.find((id) => !origenDe.has(id));
        if (faltante !== undefined) {
          throw new NotFoundException(`No se encontró el gasto ${faltante}.`);
        }
        for (const origen of origenes) {
          const error = errorDeOrigen(origen, dto.fecha);
          if (error) throw new BadRequestException(error);
        }
        // Con los orígenes bloqueados, una consulta nueva ve la copia que otra transacción confirmó.
        const copias = await this.copiasVigentes(ids, manager);
        const categorias = await this.negocios
          .para(CategoriaGasto, manager)
          .find({
            where: {
              idCategoriaGasto: In(origenes.map((g) => g.idCategoriaGasto)),
            },
          });
        const inactiva = categorias.find(
          (c) =>
            c.idEstado !== 1 &&
            dto.gastos.some(
              (g) =>
                !copias.has(g.idGastoOrigen) &&
                origenDe.get(g.idGastoOrigen)!.idCategoriaGasto ===
                  c.idCategoriaGasto,
            ),
        );
        if (inactiva) {
          throw new BadRequestException(
            `La categoría «${inactiva.nombre}» está desactivada: reactívela o quite sus gastos de la copia.`,
          );
        }

        const nuevos: number[] = [];
        const existentes: number[] = [];
        for (const item of dto.gastos) {
          const copia = copias.get(item.idGastoOrigen);
          if (copia) {
            existentes.push(copia.idGasto);
            continue;
          }
          const origen = origenDe.get(item.idGastoOrigen)!;
          nuevos.push(
            await this.registrarEn(manager, {
              fecha: dto.fecha,
              idCategoriaGasto: origen.idCategoriaGasto,
              descripcion: origen.descripcion,
              bruto:
                item.monto !== undefined
                  ? new Decimal(item.monto)
                  : origen.bruto,
              // Con un régimen que ya no factura, la copia va sin factura (decisión 15).
              conFactura: origen.conFactura && regimen!.factura,
              numeroFactura: item.numeroFactura ?? null,
              medioPago: origen.medioPago,
              esRecurrente: item.esRecurrente ?? true,
              idGastoOrigen: origen.idGasto,
              claveEnvio: null,
            }),
          );
        }
        return { copiados: nuevos, yaCopiados: existentes };
      },
    );
    return {
      copiados: await Promise.all(copiados.map((id) => this.obtener(id))),
      yaCopiados: await Promise.all(yaCopiados.map((id) => this.obtener(id))),
    };
  }

  /** La copia vigente de cada origen (a lo sumo una, por `uq_gasto_origen`). */
  private async copiasVigentes(
    idsOrigen: readonly number[],
    manager?: EntityManager,
  ): Promise<Map<number, Gasto>> {
    if (idsOrigen.length === 0) return new Map();
    const copias = await this.negocios.para(Gasto, manager).find({
      where: { idGastoOrigen: In([...idsOrigen]), anulado: false },
    });
    return new Map(copias.map((c) => [c.idGastoOrigen!, c]));
  }

  /**
   * Anula un gasto con su misma fecha (decisión 55, spec §5.2): la cabecera sin bloqueo (404) →
   * `asegurarAbierto` (un mes cerrado → 400) → la cabecera `FOR UPDATE` (ya anulado → 400) → la
   * marca → el asiento inverso. La bitácora va después del `COMMIT` (decisión 203). Anular una
   * copia la libera para copiarla de nuevo; anular un origen no toca sus copias.
   */
  async anular(id: number, motivo: string): Promise<GastoDto> {
    const anulado = await this.dataSource.transaction(async (manager) => {
      const cabeceras = this.negocios.para(Gasto, manager);
      const leido = await cabeceras.findOne({ where: { idGasto: id } });
      if (!leido) throw new NotFoundException('No se encontró el gasto.');
      await this.periodos.asegurarAbierto(manager, leido.fecha);
      const gasto = (await cabeceras.findOne({
        where: { idGasto: id },
        lock: { mode: 'pessimistic_write' },
      }))!;
      if (gasto.anulado) {
        throw new BadRequestException('Ya se anuló el gasto.');
      }
      await anularRegistro(manager, gasto, motivo, 'el gasto');

      const origen = { tipo: 'GASTO' as const, id };
      const asiento = await this.asientos.delDocumento(manager, origen);
      if (asiento) {
        await this.asientos.revertir(manager, {
          idAsiento: asiento.idAsiento,
          fecha: gasto.fecha,
        });
      } else {
        const categoria = await this.negocios
          .para(CategoriaGasto, manager)
          .findOne({ where: { idCategoriaGasto: gasto.idCategoriaGasto } });
        if (
          construidoDeGasto({ ...gasto, idCuentaGasto: categoria!.idCuenta })
            .lineas.length > 0
        ) {
          // Decisión 191: un `null` solo vale para un documento de valor cero.
          throw new Error(
            `El gasto ${gasto.numero} tiene valor y no tiene asiento automático.`,
          );
        }
      }
      return { numero: gasto.numero, fecha: gasto.fecha };
    });
    await this.bitacora.registrar(EVENTOS_BITACORA.ANULACION_DOCUMENTO, {
      documento: 'GASTO',
      id,
      numero: anulado.numero,
      fecha: anulado.fecha,
    });
    return this.obtener(id);
  }

  /** Lista paginada (por defecto el mes en curso) con el `resumen` de todo el filtro sin anulados. */
  async listar(filtro: FiltroGastosDto): Promise<PaginaGastosDto> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const hoy = this.reloj.hoy();
    const desde = filtro.desde ?? primerDiaDelMes(hoy);
    const hasta = filtro.hasta ?? hoy;
    validateDateRange(desde, hasta, 'desde', 'hasta');
    const filtrar = (consulta: SelectQueryBuilder<Gasto>) => {
      consulta.andWhere('g.fecha BETWEEN :desde AND :hasta', { desde, hasta });
      if (filtro.idCategoriaGasto !== undefined) {
        consulta.andWhere('g.idCategoriaGasto = :idCategoriaGasto', {
          idCategoriaGasto: filtro.idCategoriaGasto,
        });
      }
      if (filtro.conFactura !== undefined) {
        consulta.andWhere('g.conFactura = :conFactura', {
          conFactura: filtro.conFactura,
        });
      }
      if (filtro.soloRecurrentes) consulta.andWhere('g.esRecurrente = true');
      return consulta;
    };

    const consulta = filtrar(this.consulta());
    if (!filtro.incluirAnulados) consulta.andWhere('g.anulado = false');
    const [gastos, total] = await consulta
      .orderBy('g.fecha', 'DESC')
      .addOrderBy('g.numero', 'DESC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();

    const suma = await filtrar(
      this.negocios.para(Gasto).createQueryBuilder('g'),
    )
      .andWhere('g.anulado = false')
      .select('count(*)', 'cantidad')
      .addSelect('coalesce(sum(g.bruto), 0)', 'totalBruto')
      .addSelect('coalesce(sum(g.iva), 0)', 'totalIva')
      .addSelect('coalesce(sum(g.neto), 0)', 'totalNeto')
      .getRawOne<{
        cantidad: string;
        totalBruto: string;
        totalIva: string;
        totalNeto: string;
      }>();
    const usuarios = await conUsuarioAnulacion(this.negocios, gastos);
    return {
      items: gastos.map((g) => this.aDto(g, usuarios)),
      total,
      pagina,
      tamano,
      resumen: {
        cantidad: Number(suma?.cantidad ?? 0),
        totalBruto: aMonto(new Decimal(suma?.totalBruto ?? 0)),
        totalIva: aMonto(new Decimal(suma?.totalIva ?? 0)),
        totalNeto: aMonto(new Decimal(suma?.totalNeto ?? 0)),
      },
    };
  }

  /** El gasto; 404 si no es del negocio. */
  async obtener(id: number): Promise<GastoDto> {
    const gasto = await this.consulta()
      .andWhere('g.idGasto = :id', { id })
      .getOne();
    if (!gasto) throw new NotFoundException('No se encontró el gasto.');
    const usuarios = await conUsuarioAnulacion(this.negocios, [gasto]);
    return this.aDto(gasto, usuarios);
  }

  private consulta(): SelectQueryBuilder<Gasto> {
    return this.negocios
      .para(Gasto)
      .createQueryBuilder('g')
      .innerJoinAndSelect('g.categoriaGasto', 'c')
      .innerJoinAndSelect('g.regimen', 'r');
  }

  private aDto(
    gasto: Gasto,
    usuarios: ReadonlyMap<number, UsuarioAnulacion>,
  ): GastoDto {
    const regimen = gasto.regimen as RegimenTributario;
    return {
      idGasto: gasto.idGasto,
      numero: gasto.numero,
      fecha: gasto.fecha,
      categoria: {
        idCategoriaGasto: gasto.idCategoriaGasto,
        nombre: gasto.categoriaGasto!.nombre,
      },
      descripcion: gasto.descripcion,
      regimen: {
        idRegimen: regimen.idRegimen,
        codigo: regimen.codigo,
        nombre: regimen.nombre,
      },
      conFactura: gasto.conFactura,
      numeroFactura: gasto.numeroFactura,
      medioPago: gasto.medioPago,
      bruto: aMonto(gasto.bruto),
      iva: aMonto(gasto.iva),
      neto: aMonto(gasto.neto),
      esRecurrente: gasto.esRecurrente,
      idGastoOrigen: gasto.idGastoOrigen,
      anulado: gasto.anulado,
      motivoAnulacion: gasto.motivoAnulacion ?? null,
      usuarioAnulacion:
        gasto.usuarioAnulacion !== null
          ? (usuarios.get(gasto.usuarioAnulacion) ?? null)
          : null,
    };
  }
}
