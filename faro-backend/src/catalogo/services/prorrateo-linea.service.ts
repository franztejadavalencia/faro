import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { Decimal } from 'decimal.js';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import {
  GuardarProrrateoLineasDto,
  ProrrateoLineasDto,
} from '../dto/prorrateo-linea.dto';
import { Linea } from '../entities/linea.entity';
import { ProrrateoLinea } from '../entities/prorrateo-linea.entity';
import { aMonto } from '../utils/numeros';
import {
  errorDePorcentajes,
  sumaCien,
  sumaDePorcentajes,
} from '../utils/porcentajes-prorrateo';

/**
 * Porcentaje de gastos indirectos por línea, para el criterio `MANUAL_LINEA` (spec §5.4,
 * decisiones 143 y 175). Es la configuración **vigente** y rige en el próximo cierre.
 */
@Injectable()
export class ProrrateoLineaService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** El juego vigente, con su suma y si está completo (suma 100), para que V1 avise antes del cierre. */
  async obtener(): Promise<ProrrateoLineasDto> {
    const filas = await this.negocios.para(ProrrateoLinea).find({
      where: { idEstado: 1 },
      relations: { linea: true },
    });
    filas.sort((a, b) => a.linea!.nombre.localeCompare(b.linea!.nombre, 'es'));
    return {
      porcentajes: filas.map((f) => ({
        idLinea: f.idLinea,
        linea: f.linea!.nombre,
        porcentaje: aMonto(f.porcentaje),
      })),
      suma: aMonto(sumaDePorcentajes(filas)),
      completo: sumaCien(filas),
    };
  }

  /** Reemplaza el juego completo: desactiva las filas vigentes e inserta las nuevas. */
  async guardar(dto: GuardarProrrateoLineasDto): Promise<ProrrateoLineasDto> {
    const error = errorDePorcentajes(dto.porcentajes);
    if (error) throw new BadRequestException(error);

    const idNegocio = idNegocioDelContexto(this.contexto);
    const idUsuario = this.contexto.obtenerIdUsuario() ?? null;
    const ids = dto.porcentajes.map((p) => p.idLinea);
    await this.dataSource.transaction(async (manager) => {
      const activas = await this.negocios
        .para(Linea, manager)
        .count({ where: { idLinea: In(ids), idEstado: 1 } });
      if (activas !== ids.length) {
        throw new NotFoundException('No se encontró alguna de las líneas.');
      }
      await manager.update(
        ProrrateoLinea,
        { idNegocio, idEstado: 1 },
        { idEstado: 0, usuarioModificacion: idUsuario },
      );
      const repositorio = manager.getRepository(ProrrateoLinea);
      await repositorio.save(
        dto.porcentajes.map((p) =>
          repositorio.create({
            idLinea: p.idLinea,
            porcentaje: new Decimal(p.porcentaje),
          }),
        ),
      );
    });
    return this.obtener();
  }
}
