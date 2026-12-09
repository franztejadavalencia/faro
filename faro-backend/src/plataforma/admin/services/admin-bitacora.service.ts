import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import {
  TAMANO_PAGINA_MAXIMO,
  TAMANO_PAGINA_POR_DEFECTO,
} from '@common/dto/paginacion.dto';
import { validateDateRange, ZONA_HORARIA } from '@common/utils/date.utils';
import { Bitacora } from '@seguridad/entities/bitacora.entity';
import { nombreCompleto } from '@seguridad/utils/nombre-completo';
import { EVENTOS_DE_ADMIN } from '../constants/admin.constants';
import {
  FiltroBitacoraPlataformaDto,
  PaginaBitacoraPlataformaDto,
} from '../dto/admin.dto';

/**
 * Bitácora **de plataforma** (D16, decisión 84; spec §2: el admin no ve datos comerciales).
 * Muestra solo:
 *  1. las filas sin negocio (`id_negocio` nulo): logins fallidos de usuarios inexistentes,
 *     registros rechazados, accesos del admin; y
 *  2. las acciones del admin sobre un negocio: un evento de `EVENTOS_DE_ADMIN` **y** de autor de
 *     plataforma (`usuario.id_negocio IS NULL`), nunca solo por autor.
 * Los eventos de negocio (cierres, anulaciones, régimen, ventas…) no salen, ni el `user_agent`.
 */
@Injectable()
export class AdminBitacoraService {
  constructor(
    @InjectRepository(Bitacora)
    private readonly bitacoras: Repository<Bitacora>,
  ) {}

  async consultar(
    filtro: FiltroBitacoraPlataformaDto,
  ): Promise<PaginaBitacoraPlataformaDto> {
    if (filtro.desde && filtro.hasta) {
      validateDateRange(filtro.desde, filtro.hasta, 'desde', 'hasta');
    }
    const pagina = filtro.pagina ?? 1;
    const tamano = Math.min(
      filtro.tamano ?? TAMANO_PAGINA_POR_DEFECTO,
      TAMANO_PAGINA_MAXIMO,
    );

    const consulta = this.bitacoras
      .createQueryBuilder('b')
      .leftJoin('b.usuario', 'u')
      .leftJoin('u.persona', 'p')
      .leftJoin('b.negocio', 'n')
      .select([
        'b.idBitacora',
        'b.idNegocio',
        'b.fecha',
        'b.evento',
        'b.detalle',
        'b.ip',
        'b.url',
        'b.metodo',
        'u.idUsuario',
        'p.nombre',
        'p.paterno',
        'p.materno',
        'n.idNegocio',
        'n.nombre',
      ])
      .where(
        new Brackets((visibles) =>
          visibles
            .where('b.idNegocio IS NULL')
            .orWhere(
              `(b.evento IN (:...eventosDeAdmin) AND u.idUsuario IS NOT NULL AND u.idNegocio IS NULL)`,
              { eventosDeAdmin: [...EVENTOS_DE_ADMIN] },
            ),
        ),
      );
    if (filtro.evento) {
      consulta.andWhere('b.evento = :evento', { evento: filtro.evento });
    }
    if (filtro.idNegocio !== undefined) {
      consulta.andWhere('b.idNegocio = :idNegocio', {
        idNegocio: filtro.idNegocio,
      });
    }
    if (filtro.desde) {
      consulta.andWhere(
        'b.fecha >= (CAST(:desde AS date)::timestamp AT TIME ZONE :zona)',
        { desde: filtro.desde, zona: ZONA_HORARIA },
      );
    }
    if (filtro.hasta) {
      consulta.andWhere(
        'b.fecha < ((CAST(:hasta AS date) + 1)::timestamp AT TIME ZONE :zona)',
        { hasta: filtro.hasta, zona: ZONA_HORARIA },
      );
    }

    const [filas, total] = await consulta
      .orderBy('b.fecha', 'DESC')
      .addOrderBy('b.idBitacora', 'DESC')
      .skip((pagina - 1) * tamano)
      .take(tamano)
      .getManyAndCount();
    return {
      items: filas.map((f) => ({
        id: f.idBitacora,
        fecha: f.fecha,
        evento: f.evento,
        usuario: f.usuario
          ? {
              id: f.usuario.idUsuario,
              nombre: f.usuario.persona
                ? nombreCompleto(f.usuario.persona)
                : '',
            }
          : null,
        idNegocio: f.idNegocio,
        negocio: f.negocio?.nombre ?? null,
        ip: f.ip,
        detalle: f.detalle,
        url: f.url,
        metodo: f.metodo,
      })),
      total,
      pagina,
      tamano,
    };
  }
}
