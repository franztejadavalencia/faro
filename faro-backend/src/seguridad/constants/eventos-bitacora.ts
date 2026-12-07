/** Eventos de `bitacora.evento` (decisión 51). Cada tarea suma los suyos. */
export const EVENTOS_BITACORA = {
  /** Sesión abierta. Tras la 2FA, `detalle.metodo` (`TOTP` | `RESPALDO`). */
  LOGIN_OK: 'LOGIN_OK',
  /** Clave correcta; falta configurar o verificar la 2FA (sin sesión aún). */
  LOGIN_2FA_PENDIENTE: 'LOGIN_2FA_PENDIENTE',
  /**
   * `detalle.motivo` con un `MOTIVO_LOGIN_FALLIDO`. Si el usuario no existe,
   * `detalle.usuario` guarda lo escrito (máx. 100 caracteres) en la bitácora de
   * **plataforma** (`id_negocio` nulo, solo la ve el admin). Nunca la clave
   * (OWASP Logging Cheat Sheet).
   */
  LOGIN_FALLIDO: 'LOGIN_FALLIDO',
  /** Al llegar a `MAX_INTENTOS_FALLIDOS`, por login o por cambio de clave. */
  BLOQUEO_CUENTA: 'BLOQUEO_CUENTA',
  CAMBIO_CLAVE: 'CAMBIO_CLAVE',
  /** Clave actual incorrecta (o cuenta bloqueada) al cambiar la clave. */
  CAMBIO_CLAVE_FALLIDO: 'CAMBIO_CLAVE_FALLIDO',
  /** Se generó un secreto TOTP pendiente (QR entregado). Con la IP del contexto. */
  CONFIGURAR_2FA: 'CONFIGURAR_2FA',
  /** Primer código correcto: la 2FA queda activa y se entregan los códigos. */
  ACTIVACION_2FA: 'ACTIVACION_2FA',
  /** `detalle.motivo` con un `MOTIVO_2FA_FALLIDO`. Nunca el código. */
  VERIFICACION_2FA_FALLIDA: 'VERIFICACION_2FA_FALLIDA',
  /** Un rol cambió sus permisos: `detalle` = rol, `activados` y `desactivados`. */
  CAMBIO_PERMISOS: 'CAMBIO_PERMISOS',
  /** La 2FA del dueño se apagó (clave + código). */
  DESACTIVACION_2FA: 'DESACTIVACION_2FA',
  CODIGOS_RESPALDO_REGENERADOS: 'CODIGOS_RESPALDO_REGENERADOS',
  USUARIO_CREADO: 'USUARIO_CREADO',
  /** `detalle`: rol anterior y nuevo si cambió el rol. */
  USUARIO_ACTUALIZADO: 'USUARIO_ACTUALIZADO',
  USUARIO_DESACTIVADO: 'USUARIO_DESACTIVADO',
  /** Un tercero (dueño o plataforma) restableció la clave de `detalle.idUsuarioObjetivo`. */
  CLAVE_RESTABLECIDA: 'CLAVE_RESTABLECIDA',
  USUARIO_DESBLOQUEADO: 'USUARIO_DESBLOQUEADO',
  ROL_CREADO: 'ROL_CREADO',
  ROL_ACTUALIZADO: 'ROL_ACTUALIZADO',
  ROL_ELIMINADO: 'ROL_ELIMINADO',
  /** Un dueño se registró (D2): negocio y usuario nuevos; `detalle.idNegocio`. */
  NEGOCIO_REGISTRADO: 'NEGOCIO_REGISTRADO',
  /**
   * El registro público se rechazó (D2, B1). `detalle.motivo` con un `MOTIVOS_REGISTRO_RECHAZADO` y
   * el correo truncado a `MAX_USUARIO_EN_BITACORA`, en la bitácora de **plataforma**. Nunca la
   * clave.
   */
  REGISTRO_RECHAZADO: 'REGISTRO_RECHAZADO',
  /** El régimen tributario cambió desde una fecha (D2): anterior, nuevo y `fechaDesde`. */
  CAMBIO_REGIMEN: 'CAMBIO_REGIMEN',
  /**
   * Un documento se anuló (D8, decisión 203; spec §4.2): `detalle` = `documento` (`AJUSTE_INVENTARIO`,
   * luego `COMPRA`, `VENTA`, `GASTO`), `id`, `numero` y la `fecha` de negocio de la anulación. Se
   * escribe después del `COMMIT`.
   */
  ANULACION_DOCUMENTO: 'ANULACION_DOCUMENTO',
  /**
   * Un mes se cerró (D13, spec §4.9): `detalle` = `mes` (`AAAA-MM`), `criterio`, `gastoTotal`,
   * `gastoSinAsignar` y, con `MANUAL_LINEA`, los `porcentajes` usados (decisión 175). Después del
   * `COMMIT`.
   */
  CIERRE_MES: 'CIERRE_MES',
  /** El último mes cerrado se reabrió (D13, spec §4.9): `mes` y `motivo`. Después del `COMMIT`. */
  REAPERTURA_MES: 'REAPERTURA_MES',
  /**
   * La plataforma suspendió un negocio (D16, spec §4.1): `detalle` = `actor` (`PLATAFORMA`) y
   * `motivo`. Va a la bitácora **del negocio** (`id_negocio` = el suspendido).
   */
  NEGOCIO_SUSPENDIDO: 'NEGOCIO_SUSPENDIDO',
  /** La plataforma reactivó un negocio (D16): `actor` y `motivo` opcional. */
  NEGOCIO_ACTIVADO: 'NEGOCIO_ACTIVADO',
  /**
   * La plataforma apagó la 2FA del dueño (D16, decisión 97): `idUsuarioObjetivo`, `actor` y
   * `motivo`. Nunca el secreto ni los códigos.
   */
  RESTABLECIMIENTO_2FA: 'RESTABLECIMIENTO_2FA',
} as const;

export type EventoBitacora =
  (typeof EVENTOS_BITACORA)[keyof typeof EVENTOS_BITACORA];

export const MOTIVOS_REGISTRO_RECHAZADO = {
  CORREO_EXISTENTE: 'CORREO_EXISTENTE',
} as const;

export const MOTIVOS_LOGIN_FALLIDO = {
  USUARIO_INEXISTENTE: 'USUARIO_INEXISTENTE',
  BLOQUEADO: 'BLOQUEADO',
  CLAVE_INCORRECTA: 'CLAVE_INCORRECTA',
  NEGOCIO_SUSPENDIDO: 'NEGOCIO_SUSPENDIDO',
} as const;

export const MOTIVOS_2FA_FALLIDO = {
  BLOQUEADO: 'BLOQUEADO',
  CODIGO_INCORRECTO: 'CODIGO_INCORRECTO',
  /** El código es de un paso ya aceptado (RFC 6238 §5.2, ASVS V2.8.5). */
  CODIGO_REUSADO: 'CODIGO_REUSADO',
  /** Sin secreto: no se llamó a configurar. */
  SIN_CONFIGURAR: 'SIN_CONFIGURAR',
  /** Reautenticación con sesión (B7): la clave actual no coincide. */
  CLAVE_INCORRECTA: 'CLAVE_INCORRECTA',
} as const;

/** Largo máximo de `detalle.usuario` en un login fallido. */
export const MAX_USUARIO_EN_BITACORA = 100;
