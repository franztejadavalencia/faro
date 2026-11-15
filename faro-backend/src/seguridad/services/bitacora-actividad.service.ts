import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BitacoraActividad } from '@common/actividad/bitacora-actividad.entity';
import {
  TAMANO_PAGINA_MAXIMO,
  TAMANO_PAGINA_POR_DEFECTO,
} from '@common/dto/paginacion.dto';
import { RequestContextService } from '@common/services/request-context.service';
import { validateDateRange, ZONA_HORARIA } from '@common/utils/date.utils';
import {
  FiltroBitacoraActividadDto,
  PaginaActividadDto,
} from '../dto/filtro-bitacora-actividad.dto';
import { Persona } from '../entities/persona.entity';
import { Usuario } from '../entities/usuario.entity';
import { nombreCompleto } from '../utils/nombre-completo';

interface FilaActividad {
  id: number;
  fecha: Date;
  metodo: string;
  ruta: string;
  modulo: string | null;
  opcion: string | null;
  estadoHttp: number;
  ip: string | null;
  idSolicitud: string;
  idUsuario: number | null;
  nombre: string | null;
  paterno: string | null;
  materno: string | null;
}

/**
 * Lectura de la bitácora de actividad **del negocio de la sesión** (decisión
 * 115). Como `BitacoraService.consultar` (decisión 84): falla cerrado, el
 * negocio sale del contexto y nunca del filtro, y sin él responde 403. Las filas
 * de plataforma y las de pedidos sin sesión (`id_negocio` nulo) no se ven aquí:
 * las lee D14. La escritura es de `ActividadService` (`common/`).
 */
@Injectable()
export class BitacoraActividadService {
  constructor(
    @InjectRepository(BitacoraActividad)
    private readonly actividades: Repository<BitacoraActividad>,
    private readonly contexto: RequestContextService,
  ) {}

  async consultar(
    filtro: FiltroBitacoraActividadDto,
  ): Promise<PaginaActividadDto> {
    const idNegocio = this.contexto.obtenerIdNegocio();
    if (idNegocio === undefined) {
      throw new ForbiddenException('Esta operación requiere un negocio.');
    }
    if (filtro.desde && filtro.hasta) {
      validateDateRange(filtro.desde, filtro.hasta, 'desde', 'hasta');
    }
    const pagina = filtro.pagina ?? 1;
    const tamano = Math.min(
      filtro.tamano ?? TAMANO_PAGINA_POR_DEFECTO,
      TAMANO_PAGINA_MAXIMO,
    );

    const consulta = this.actividades
      .createQueryBuilder('a')
      // Sin FK (decisión 115): el usuario se une por id y por el mismo negocio.
      .leftJoin(
        Usuario,
        'u',
        'u.idUsuario = a.idUsuario AND u.idNegocio = a.idNegocio',
      )
      .leftJoin(Persona, 'p', 'p.idPersona = u.idPersona')
      .where('a.idNegocio = :idNegocio', { idNegocio });
    if (filtro.idUsuario !== undefined) {
      consulta.andWhere('a.idUsuario = :idUsuario', {
        idUsuario: filtro.idUsuario,
      });
    }
    if (filtro.modulo) {
      consulta.andWhere('a.modulo = :modulo', { modulo: filtro.modulo });
    }
    if (filtro.desde) {
      consulta.andWhere(
        'a.fecha >= (CAST(:desde AS date)::timestamp AT TIME ZONE :zona)',
        { desde: filtro.desde, zona: ZONA_HORARIA },
      );
    }
    if (filtro.hasta) {
      consulta.andWhere(
        'a.fecha < ((CAST(:hasta AS date) + 1)::timestamp AT TIME ZONE :zona)',
        { hasta: filtro.hasta, zona: ZONA_HORARIA },
      );
    }
    if (filtro.idSolicitud) {
      // El DTO solo deja pasar hexadecimal y guiones: sin comodines propios.
      consulta.andWhere('CAST(a.idSolicitud AS text) LIKE :solicitud', {
        solicitud: `${filtro.idSolicitud}%`,
      });
    }

    const total = await consulta.getCount();
    const filas = await consulta
      .select([
        'a.idBitacoraActividad AS "id"',
        'a.fecha AS "fecha"',
        'a.metodo AS "metodo"',
        'a.ruta AS "ruta"',
        'a.modulo AS "modulo"',
        'a.opcion AS "opcion"',
        'a.estadoHttp AS "estadoHttp"',
        'a.ip AS "ip"',
        'a.idSolicitud AS "idSolicitud"',
        'u.idUsuario AS "idUsuario"',
        'p.nombre AS "nombre"',
        'p.paterno AS "paterno"',
        'p.materno AS "materno"',
      ])
      .orderBy('a.fecha', 'DESC')
      .addOrderBy('a.idBitacoraActividad', 'DESC')
      .offset((pagina - 1) * tamano)
      .limit(tamano)
      .getRawMany<FilaActividad>();

    return {
      items: filas.map((f) => ({
        id: f.id,
        fecha: f.fecha,
        usuario:
          f.idUsuario === null
            ? null
            : {
                id: f.idUsuario,
                nombre: nombreCompleto({
                  nombre: f.nombre ?? '',
                  paterno: f.paterno,
                  materno: f.materno,
                }),
              },
        metodo: f.metodo,
        ruta: f.ruta,
        modulo: f.modulo,
        opcion: f.opcion,
        estadoHttp: f.estadoHttp,
        ip: f.ip,
        idSolicitud: f.idSolicitud,
      })),
      total,
      pagina,
      tamano,
    };
  }
}
