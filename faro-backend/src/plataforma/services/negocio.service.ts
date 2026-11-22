import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import {
  ActualizarNegocioDto,
  NegocioDto,
  RegimenTributarioDto,
} from '../dto/negocio.dto';
import { Negocio } from '../entities/negocio.entity';
import { RegimenTributario } from '../entities/regimen-tributario.entity';
import { idNegocioDelContexto } from './contexto-negocio';
import { RegimenService } from './regimen.service';

export function aRegimenDto(regimen: RegimenTributario): RegimenTributarioDto {
  return {
    codigo: regimen.codigo,
    nombre: regimen.nombre,
    factura: regimen.factura,
    tasaIva: regimen.tasaIva.toFixed(4),
    tasaIt: regimen.tasaIt.toFixed(4),
  };
}

/**
 * Configuración del negocio de la sesión (D1, respuesta 7). El negocio sale
 * del contexto, nunca de la ruta: `negocio` no es una tabla con `id_negocio`
 * y por eso no pasa por `NegocioRepository`.
 */
@Injectable()
export class NegocioService {
  constructor(
    @InjectRepository(Negocio)
    private readonly negociosRepo: Repository<Negocio>,
    private readonly contexto: RequestContextService,
    private readonly regimenes: RegimenService,
    private readonly reloj: Reloj,
  ) {}

  async obtener(): Promise<NegocioDto> {
    return this.aDto(await this.delContexto());
  }

  /** Solo nombre, NIT y criterio de prorrateo; rige desde el próximo cierre. */
  async actualizar(dto: ActualizarNegocioDto): Promise<NegocioDto> {
    const negocio = await this.delContexto();
    if (dto.nombre !== undefined) negocio.nombre = dto.nombre;
    if (dto.nit !== undefined) negocio.nit = dto.nit;
    if (dto.criterioProrrateo !== undefined) {
      negocio.criterioProrrateo = dto.criterioProrrateo;
    }
    return this.aDto(await this.negociosRepo.save(negocio));
  }

  private async delContexto(): Promise<Negocio> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const negocio = await this.negociosRepo.findOneBy({ idNegocio });
    if (!negocio) throw new NotFoundException('Negocio no encontrado.');
    return negocio;
  }

  private async aDto(negocio: Negocio): Promise<NegocioDto> {
    const vigente = await this.regimenes.vigenteEn(this.reloj.hoy());
    return {
      idNegocio: negocio.idNegocio,
      nombre: negocio.nombre,
      nit: negocio.nit,
      metodoValuacion: negocio.metodoValuacion,
      criterioProrrateo: negocio.criterioProrrateo,
      fechaInicio: negocio.fechaInicio,
      regimenVigente: {
        ...aRegimenDto(vigente.regimen!),
        fechaDesde: vigente.fechaDesde,
      },
    };
  }
}
