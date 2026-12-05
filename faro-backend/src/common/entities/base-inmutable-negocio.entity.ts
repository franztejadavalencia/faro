import { Column, CreateDateColumn } from 'typeorm';

/**
 * Filas de un negocio que **nunca se actualizan** (decisión 168): asientos, kardex, detalle de
 * documentos y la foto del cierre. Solo `id_negocio`, `fecha_registro` y `usuario_registro`, sin
 * `fecha_modificacion`, `usuario_modificacion` ni `id_estado`. No hereda de `BaseEntity` (la
 * decisión 81 impide quitar columnas en una subclase).
 *
 * `NegocioRepository` la acepta para leer y `AuditoriaSubscriber` la audita al insertar con
 * `save()` sobre una instancia (decisión 188): pone `id_negocio` y `usuario_registro` del contexto.
 * El `UPDATE` y el `DELETE` los impide el trigger `fn_solo_insercion` donde corresponde.
 */
export abstract class BaseInmutableNegocioEntity {
  @Column({ name: 'id_negocio', type: 'integer' })
  idNegocio!: number;

  @CreateDateColumn({ name: 'fecha_registro', type: 'timestamptz' })
  fechaRegistro!: Date;

  @Column({ name: 'usuario_registro', type: 'integer', nullable: true })
  usuarioRegistro!: number | null;
}
