import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '@models/http/api-error.model';

/** Cabecera con el Nº de solicitud (B9, decisión 114). */
export const CABECERA_ID_SOLICITUD = 'X-Request-Id';

const MENSAJE_INESPERADO = 'Ocurrió un error inesperado.';
const MENSAJE_SIN_CONEXION = 'Sin conexión con el servidor';

/** Lo que el cuerpo de un error puede traer: el de B9, o parte de él. */
type CuerpoError = Partial<ApiError>;

export interface ErrorApiLeido {
  mensajes: string[];
  estadoHttp?: number;
  idSolicitud?: string;
  /** `metodo ruta`, p. ej. `POST /api/usuarios`. */
  operacion?: string;
  metodo?: string;
  /** Sin respuesta del servidor (caído o sin red). */
  sinConexion: boolean;
}

function esCuerpoError(valor: unknown): valor is CuerpoError {
  return typeof valor === 'object' && valor !== null;
}

function mensajesDe(cuerpo: CuerpoError | null): string[] {
  const crudo = cuerpo?.message;
  const lista = Array.isArray(crudo) ? crudo : crudo ? [crudo] : [];
  const mensajes = lista.map((m) => String(m)).filter(Boolean);
  return mensajes.length ? mensajes : [MENSAJE_INESPERADO];
}

/**
 * Lee un error de HTTP (o cualquier otro): `message` texto o arreglo, el Nº de la cabecera
 * `X-Request-Id` o del cuerpo, `metodo` y `ruta`. Un `status 0` es "Sin conexión con el servidor".
 */
export function leerErrorApi(error: unknown): ErrorApiLeido {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return { mensajes: [MENSAJE_SIN_CONEXION], sinConexion: true };
    }
    const cuerpo = esCuerpoError(error.error) ? error.error : null;
    const metodo = cuerpo?.metodo;
    return {
      mensajes: mensajesDe(cuerpo),
      estadoHttp: error.status,
      idSolicitud:
        error.headers?.get(CABECERA_ID_SOLICITUD) ??
        cuerpo?.idSolicitud ??
        undefined,
      operacion:
        metodo && cuerpo?.ruta ? `${metodo} ${cuerpo.ruta}` : undefined,
      metodo,
      sinConexion: false,
    };
  }
  if (error instanceof Error) {
    return {
      mensajes: [error.message || MENSAJE_INESPERADO],
      sinConexion: false,
    };
  }
  const cuerpo = esCuerpoError(error) && 'error' in error ? error.error : null;
  return {
    mensajes: mensajesDe(esCuerpoError(cuerpo) ? cuerpo : null),
    sinConexion: false,
  };
}

/** Título de un error sin `operacion` explícita, según el método del pedido. */
export function tituloPorMetodo(metodo?: string): string {
  switch (metodo) {
    case 'GET':
      return 'No se pudo cargar';
    case 'DELETE':
      return 'No se pudo eliminar';
    case 'POST':
    case 'PUT':
    case 'PATCH':
      return 'No se pudo guardar';
    default:
      return 'Error';
  }
}

/** Primeros 8 caracteres del Nº de solicitud, para mostrarlo. */
export function numeroCorto(idSolicitud?: string): string | undefined {
  return idSolicitud?.slice(0, 8);
}

const ETIQUETA: Record<string, string> = {
  exito: 'Éxito',
  info: 'Información',
  advertencia: 'Advertencia',
  error: 'Error',
};

/** Quién tenía la sesión al copiar (sin login: la sesión de FARO no lo trae). */
export interface DatosCopia {
  usuario?: string | null;
  negocio?: string | null;
}

/** Texto plano para pegar en un correo o en WhatsApp (formato de SPEC-44 D4 de SIAP-Dev). */
export function textoParaCopiar(
  aviso: {
    tipo: string;
    fecha: string;
    titulo: string;
    mensajes: string[];
    pantalla: string;
    operacion?: string;
    estadoHttp?: number;
    idSolicitud?: string;
  },
  datos: DatosCopia = {},
): string {
  const fecha = new Date(aviso.fecha);
  const dos = (n: number) => String(n).padStart(2, '0');
  const f = `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())} ${dos(fecha.getHours())}:${dos(fecha.getMinutes())}:${dos(fecha.getSeconds())}`;
  const lineas = [
    `FARO — ${ETIQUETA[aviso.tipo] ?? aviso.tipo}`,
    `Fecha: ${f}`,
  ];
  if (datos.usuario) lineas.push(`Usuario: ${datos.usuario}`);
  if (datos.negocio) lineas.push(`Negocio: ${datos.negocio}`);
  lineas.push(`Pantalla: ${aviso.pantalla}`);
  if (aviso.operacion) lineas.push(`Operación: ${aviso.operacion}`);
  if (aviso.estadoHttp) lineas.push(`Estado: ${aviso.estadoHttp}`);
  if (aviso.idSolicitud) lineas.push(`Nº de solicitud: ${aviso.idSolicitud}`);
  if (aviso.titulo) lineas.push(`Título: ${aviso.titulo}`);
  lineas.push(
    aviso.mensajes.length > 1
      ? `Motivo:\n${aviso.mensajes.map((m) => `- ${m}`).join('\n')}`
      : `Motivo: ${aviso.mensajes[0] ?? ''}`,
  );
  return lineas.join('\n');
}
