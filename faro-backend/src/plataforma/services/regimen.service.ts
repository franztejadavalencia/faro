import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { fechaLegible } from '@common/utils/date.utils';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { CodigoRegimen } from '../constants/plataforma.constants';
import { CambiarRegimenDto, RegimenVigenteDto } from '../dto/negocio.dto';
import { NegocioRegimen } from '../entities/negocio-regimen.entity';
import { Negocio } from '../entities/negocio.entity';
import { RegimenTributario } from '../entities/regimen-tributario.entity';
import { errorDeCambioRegimen } from '../utils/cambio-regimen';
import { idNegocioDelContexto } from './contexto-negocio';
import { PeriodoService } from './periodo.service';

function aRegimenVigenteDto(
  regimen: RegimenTributario,
  fechaDesde: string,
): RegimenVigenteDto {
  return {
    codigo: regimen.codigo as CodigoRegimen,
    nombre: regimen.nombre,
    factura: regimen.factura,
    tasaIva: regimen.tasaIva.toFixed(4),
    tasaIt: regimen.tasaIt.toFixed(4),
    fechaDesde,
  };
}

/** Catálogo de regímenes e historial del negocio (decisión 15, spec §5.1). */
@Injectable()
export class RegimenService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    @InjectRepository(RegimenTributario)
    private readonly regimenes: Repository<RegimenTributario>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
    private readonly periodos: PeriodoService,
    private readonly bitacora: BitacoraService,
  ) {}

  catalogo(): Promise<RegimenTributario[]> {
    return this.regimenes.find({
      where: { idEstado: 1 },
      order: { idRegimen: 'ASC' },
    });
  }

  /**
   * Régimen vigente en `fecha` para el negocio del contexto: la fila con la
   * mayor `fecha_desde <= fecha`. Los documentos (D7 a D9) copian su
   * `id_regimen`. Sin ninguna fila, el negocio está mal registrado → 500.
   */
  async vigenteEn(
    fecha: string,
    manager?: EntityManager,
  ): Promise<NegocioRegimen> {
    const vigente = await this.negocios
      .para(NegocioRegimen, manager)
      .createQueryBuilder('nr')
      .innerJoinAndSelect('nr.regimen', 'r')
      .andWhere('nr.idEstado = 1')
      .andWhere('nr.fechaDesde <= :fecha', { fecha })
      .orderBy('nr.fechaDesde', 'DESC')
      .getOne();
    if (!vigente) {
      throw new InternalServerErrorException(
        `El negocio no tiene régimen tributario vigente al ${fecha}.`,
      );
    }
    return vigente;
  }

  /** Historial del negocio de la sesión, del más reciente al primero. */
  async historial(): Promise<RegimenVigenteDto[]> {
    const filas = await this.negocios.para(NegocioRegimen).find({
      where: { idEstado: 1 },
      relations: { regimen: true },
      order: { fechaDesde: 'DESC' },
    });
    return filas.map((f) => aRegimenVigenteDto(f.regimen!, f.fechaDesde));
  }

  /**
   * Cambia el régimen desde el día 1 de un mes abierto (spec §5.1, decisión 15). **No recalcula**
   * nada: cada documento conserva el `id_regimen` de su fecha. Bloquea la fila del negocio para
   * que dos cambios simultáneos no se pisen, y deja `CAMBIO_REGIMEN` en la bitácora.
   */
  async cambiar(dto: CambiarRegimenDto): Promise<RegimenVigenteDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const nuevo = await this.regimenes.findOneBy({
      codigo: dto.regimen,
      idEstado: 1,
    });
    if (!nuevo) throw new BadRequestException('El régimen no existe.');

    const anterior = await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(Negocio).findOne({
        where: { idNegocio },
        lock: { mode: 'pessimistic_write' },
      });
      const ultima = await this.negocios.para(NegocioRegimen, manager).findOne({
        where: { idEstado: 1 },
        relations: { regimen: true },
        order: { fechaDesde: 'DESC' },
      });
      if (!ultima) {
        throw new InternalServerErrorException(
          'El negocio no tiene régimen tributario registrado.',
        );
      }
      const codigoActual = ultima.regimen!.codigo as CodigoRegimen;
      const error = errorDeCambioRegimen(dto.fechaDesde, {
        hoy: this.reloj.hoy(),
        ultimoCerrado: await this.periodos.ultimoCerrado(manager),
        ultimaFechaDesde: ultima.fechaDesde,
        regimenActual: codigoActual,
        regimenNuevo: dto.regimen,
      });
      if (error) throw new BadRequestException(error);
      // Un documento de ese mes ya usó el régimen anterior (decisión 15): no se cambia debajo.
      if (await this.hayDocumentosDesde(manager, idNegocio, dto.fechaDesde)) {
        throw new ConflictException(
          `Ya hay documentos con fecha desde el ${fechaLegible(dto.fechaDesde)}: ` +
            'el nuevo régimen debe regir desde un mes sin documentos.',
        );
      }
      await manager.save(
        manager.create(NegocioRegimen, {
          idNegocio,
          idRegimen: nuevo.idRegimen,
          fechaDesde: dto.fechaDesde,
        }),
      );
      return codigoActual;
    });

    await this.bitacora.registrar(EVENTOS_BITACORA.CAMBIO_REGIMEN, {
      anterior,
      nuevo: dto.regimen,
      fechaDesde: dto.fechaDesde,
    });
    return aRegimenVigenteDto(nuevo, dto.fechaDesde);
  }

  /**
   * ¿El negocio ya tiene compras, ventas o gastos con fecha igual o posterior a `fecha`? (decisiones
   * 15 y 161; completado en D5). Cuenta **también los anulados**: conservan su `id_regimen` y su
   * asiento. Los ajustes no entran: no dependen del régimen (decisión 180). SQL con el `manager` de
   * la transacción del cambio, después del bloqueo de la fila del negocio, y **siempre** con el
   * `idNegocio` recibido; usa `ix_<doc>_fecha` y no importa entidades de otros módulos.
   */
  async hayDocumentosDesde(
    manager: EntityManager,
    idNegocio: number,
    fecha: string,
  ): Promise<boolean> {
    const [fila] = await manager.query<{ hay: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM compra WHERE id_negocio = $1 AND fecha >= $2)
           OR EXISTS (SELECT 1 FROM venta WHERE id_negocio = $1 AND fecha >= $2)
           OR EXISTS (SELECT 1 FROM gasto WHERE id_negocio = $1 AND fecha >= $2) AS hay`,
      [idNegocio, fecha],
    );
    return fila.hay;
  }
}
