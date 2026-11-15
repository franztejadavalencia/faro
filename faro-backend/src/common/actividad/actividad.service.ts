import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getErrorMessage } from '../utils/error-message';
import { BitacoraActividad } from './bitacora-actividad.entity';

export interface RegistroActividad {
  idNegocio?: number | null;
  idUsuario?: number | null;
  metodo: string;
  /** URL con o sin texto de consulta; se guarda sin él. */
  ruta: string;
  modulo?: string | null;
  opcion?: string | null;
  estadoHttp: number;
  ip?: string | null;
  idSolicitud: string;
}

const MAX_RUTA = 300;
const MAX_METODO = 10;
const MAX_IP = 64;

/** URL sin el texto de consulta (los filtros pueden traer datos personales). */
export function rutaSinConsulta(url: string): string {
  return url.split('?')[0];
}

/**
 * Escritura de `bitacora_actividad` (decisión 115). La llaman el filtro global
 * (errores) y `ContextoRequestInterceptor` (escrituras exitosas). Un `insert`
 * **sin esperar**: si falla, va al log con el Nº de solicitud y la respuesta no
 * cambia. Nunca recibe el cuerpo del pedido ni cabeceras.
 */
@Injectable()
export class ActividadService {
  private readonly logger = new Logger(ActividadService.name);

  constructor(
    @InjectRepository(BitacoraActividad)
    private readonly actividades: Repository<BitacoraActividad>,
  ) {}

  registrar(registro: RegistroActividad): void {
    try {
      void this.actividades
        .insert({
          idNegocio: registro.idNegocio ?? null,
          idUsuario: registro.idUsuario ?? null,
          metodo: registro.metodo.slice(0, MAX_METODO),
          ruta: rutaSinConsulta(registro.ruta).slice(0, MAX_RUTA),
          modulo: registro.modulo ?? null,
          opcion: registro.opcion ?? null,
          estadoHttp: registro.estadoHttp,
          ip: registro.ip?.slice(0, MAX_IP) ?? null,
          idSolicitud: registro.idSolicitud,
        })
        .catch((error: unknown) => this.avisar(registro, error));
    } catch (error: unknown) {
      this.avisar(registro, error);
    }
  }

  private avisar(registro: RegistroActividad, error: unknown): void {
    this.logger.error(
      `[${registro.idSolicitud}] No se pudo escribir la bitácora de actividad: ${getErrorMessage(error)}`,
    );
  }
}
