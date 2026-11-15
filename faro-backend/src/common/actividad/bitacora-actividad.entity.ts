import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Bitácora de actividad (decisión 115, SPEC-41 D13 de SIAP-Dev): una fila por
 * escritura exitosa (`POST`, `PUT`, `PATCH`, `DELETE`) y por todo error ≥ 400,
 * **sin el cuerpo** del pedido. Distinta de `bitacora` (eventos de seguridad con
 * `detalle`).
 *
 * De solo inserción (trigger `tr_bitacora_actividad_solo_insercion`). **Sin FK** a
 * `negocio` ni `usuario` (B9, pregunta 2): escribirla nunca debe fallar, vive en
 * `common/` (que no importa entidades de otros módulos) y los ids salen del token
 * ya verificado. No hereda de ninguna base: la escribe `ActividadService` y la lee
 * `BitacoraActividadService` (`seguridad/`), que filtra por el negocio del
 * contexto (como `bitacora`, decisión 84).
 */
@Entity('bitacora_actividad')
@Index('ix_bitacora_actividad_negocio_fecha', ['idNegocio', 'fecha'])
@Index('ix_bitacora_actividad_usuario_fecha', ['idUsuario', 'fecha'])
@Index('ix_bitacora_actividad_solicitud', ['idSolicitud'])
export class BitacoraActividad {
  @PrimaryGeneratedColumn({
    name: 'id_bitacora_actividad',
    primaryKeyConstraintName: 'pk_bitacora_actividad',
  })
  idBitacoraActividad!: number;

  /** `null` = plataforma o pedido sin sesión. */
  @Column({ name: 'id_negocio', type: 'integer', nullable: true })
  idNegocio!: number | null;

  /** `null` = pedido sin sesión (login, token inválido, ruta inexistente). */
  @Column({ name: 'id_usuario', type: 'integer', nullable: true })
  idUsuario!: number | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  fecha!: Date;

  @Column({ type: 'varchar', length: 10 })
  metodo!: string;

  /** URL sin el texto de consulta, hasta 300 caracteres. */
  @Column({ type: 'varchar', length: 300 })
  ruta!: string;

  /** Módulo de `@RequierePermiso`; `null` en rutas públicas o de la propia cuenta. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  modulo!: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  opcion!: string | null;

  @Column({ name: 'estado_http', type: 'integer' })
  estadoHttp!: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'id_solicitud', type: 'uuid' })
  idSolicitud!: string;
}
