export type AvisoTipo = 'exito' | 'info' | 'advertencia' | 'error';

/** Un aviso mostrado al usuario. Nunca lleva token ni cuerpo del pedido. */
export interface Aviso {
  id: string;
  /** ISO 8601. */
  fecha: string;
  tipo: AvisoTipo;
  titulo: string;
  /** Un texto, o varios (el arreglo de mensajes del `ValidationPipe`). */
  mensajes: string[];
  /** URL del frontend donde ocurrió, sin consulta. */
  pantalla: string;
  /** Método y ruta de la API (solo errores del backend). */
  operacion?: string;
  estadoHttp?: number;
  idSolicitud?: string;
}
