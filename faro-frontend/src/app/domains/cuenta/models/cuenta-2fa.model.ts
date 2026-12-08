import { RespuestaSesion } from '@models/auth/sesion.model';

/** `GET /api/cuenta/2fa` (B7, decisión 103). */
export interface EstadoCuenta2fa {
  activo: boolean;
  codigosRespaldoRestantes: number;
}

/** `POST /api/cuenta/2fa/activar`: la sesión **nueva** (sube `version_sesion`) y los códigos, que no se repiten. */
export interface RespuestaActivacion2fa extends RespuestaSesion {
  codigosRespaldo: string[];
}

export interface RespuestaCodigosRespaldo {
  codigosRespaldo: string[];
}
