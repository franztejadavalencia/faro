import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { NegocioRegimen } from '../entities/negocio-regimen.entity';
import { RegimenTributario } from '../entities/regimen-tributario.entity';

/** Catálogo de regímenes e historial del negocio (decisión 15, spec §5.1). */
@Injectable()
export class RegimenService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    @InjectRepository(RegimenTributario)
    private readonly regimenes: Repository<RegimenTributario>,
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
}
