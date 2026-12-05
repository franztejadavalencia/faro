import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Negocio } from '../entities/negocio.entity';
import { Periodo } from '../entities/periodo.entity';
import {
  errorDeFechaDocumento,
  MesCalendario,
  mesDe,
  mesLegible,
} from '../utils/fechas-periodo';
import { idNegocioDelContexto } from './contexto-negocio';

/**
 * Periodos a demanda (decisiones 39 y 59, D1). `asegurarAbierto` es el
 * **paso 1** de la transacción de todo documento (`architecture.md` §9).
 */
@Injectable()
export class PeriodoService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    private readonly reloj: Reloj,
  ) {}

  /**
   * Valida la fecha de un documento, crea su periodo `ABIERTO` si es un mes
   * nuevo y lo bloquea en modo compartido (`FOR SHARE`) hasta el fin de la
   * transacción: el cierre (D11) lo bloquea en exclusivo y espera.
   *
   * Antes lee la fila del **negocio** con `FOR SHARE` (decisión 190): el cambio de régimen la
   * bloquea en exclusivo, así que espera a los documentos en curso y un documento que llega
   * durante el cambio espera y lee el régimen nuevo. Varios documentos a la vez no se bloquean
   * entre sí.
   *
   * 400 si la fecha es futura, anterior a `fecha_inicio` o de un mes igual o
   * anterior al último cerrado; 403 sin negocio en el contexto.
   */
  async asegurarAbierto(
    manager: EntityManager,
    fecha: string,
  ): Promise<Periodo> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const negocio = await manager.getRepository(Negocio).findOne({
      where: { idNegocio },
      lock: { mode: 'pessimistic_read' },
    });
    if (!negocio) {
      throw new InternalServerErrorException(
        `El negocio ${idNegocio} del contexto no existe.`,
      );
    }

    const error = errorDeFechaDocumento(fecha, {
      hoy: this.reloj.hoy(),
      fechaInicio: negocio.fechaInicio,
      ultimoCerrado: await this.ultimoCerrado(manager),
    });
    if (error) throw new BadRequestException(error);

    const { anio, mes } = mesDe(fecha);
    // SQL explícito: `ON CONFLICT` resuelve la carrera de dos documentos del
    // mismo mes nuevo sin abortar la transacción. No pasa por `save()`, así
    // que la auditoría va a mano.
    const idUsuario = this.contexto.obtenerIdUsuario() ?? null;
    await manager.query(
      `INSERT INTO periodo (id_negocio, anio, mes, estado, usuario_registro, usuario_modificacion)
       VALUES ($1, $2, $3, 'ABIERTO', $4, $4)
       ON CONFLICT (id_negocio, anio, mes) DO NOTHING`,
      [idNegocio, anio, mes, idUsuario],
    );

    const periodo = await this.negocios.para(Periodo, manager).findOne({
      where: { anio, mes },
      lock: { mode: 'pessimistic_read' },
    });
    if (!periodo) {
      throw new InternalServerErrorException(
        `No se encontró el periodo ${mesLegible({ anio, mes })} recién asegurado.`,
      );
    }
    // Un cierre que terminó entre la validación y el bloqueo.
    if (periodo.estado !== 'ABIERTO') {
      throw new BadRequestException(
        `El mes ${mesLegible({ anio, mes })} está cerrado. Registre la operación con una fecha de un mes abierto.`,
      );
    }
    return periodo;
  }

  /** Último mes `CERRADO` del negocio del contexto, o `null`. */
  async ultimoCerrado(manager?: EntityManager): Promise<MesCalendario | null> {
    const periodo = await this.negocios.para(Periodo, manager).findOne({
      where: { estado: 'CERRADO' },
      order: { anio: 'DESC', mes: 'DESC' },
    });
    return periodo ? { anio: periodo.anio, mes: periodo.mes } : null;
  }
}
