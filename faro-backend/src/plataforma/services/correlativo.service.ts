import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { RequestContextService } from '@common/services/request-context.service';
import { TipoCorrelativo } from '../constants/plataforma.constants';
import { idNegocioDelContexto } from './contexto-negocio';

/**
 * Correlativo por tipo de documento y negocio (decisión 37), continuo (D1,
 * respuesta 5).
 */
@Injectable()
export class CorrelativoService {
  constructor(private readonly contexto: RequestContextService) {}

  /**
   * Siguiente número, en la transacción del documento (`manager`). Un solo
   * `upsert`: crea el contador si falta (sin la carrera de un `SELECT` previo)
   * y deja la fila bloqueada hasta el `COMMIT`, así que un documento que
   * revierte no deja huecos (D1, respuesta 4). Se toma después de bloquear las
   * existencias (orden de la decisión 31).
   */
  async siguiente(
    manager: EntityManager,
    tipo: TipoCorrelativo,
  ): Promise<number> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const idUsuario = this.contexto.obtenerIdUsuario() ?? null;
    const filas = await manager.query<{ ultimo_numero: number }[]>(
      `INSERT INTO correlativo (id_negocio, tipo_documento, ultimo_numero, usuario_registro, usuario_modificacion)
       VALUES ($1, $2, 1, $3, $3)
       ON CONFLICT (id_negocio, tipo_documento) DO UPDATE
         SET ultimo_numero = correlativo.ultimo_numero + 1,
             fecha_modificacion = now(),
             usuario_modificacion = EXCLUDED.usuario_modificacion
       RETURNING ultimo_numero`,
      [idNegocio, tipo, idUsuario],
    );
    return filas[0].ultimo_numero;
  }
}
