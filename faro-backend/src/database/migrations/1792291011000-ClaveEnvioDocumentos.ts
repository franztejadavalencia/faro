import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D11 (decisión 212, ajusta la 119 y la 208): `clave_envio` opcional en `compra` y `gasto`, como en
 * `venta`, con su índice único por negocio. Un reenvío del formulario devuelve el documento
 * guardado en vez de crear otro. `fn_documento_solo_anulacion` compara la fila entera: la clave
 * tampoco cambia después de registrar.
 */
export class ClaveEnvioDocumentos1792291011000 implements MigrationInterface {
  name = 'ClaveEnvioDocumentos1792291011000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const tabla of ['compra', 'gasto']) {
      await queryRunner.query(`ALTER TABLE "${tabla}" ADD "clave_envio" uuid`);
      await queryRunner.query(
        `CREATE UNIQUE INDEX "uq_${tabla}_clave_envio" ON "${tabla}" ("id_negocio", "clave_envio") WHERE "clave_envio" IS NOT NULL`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const tabla of ['gasto', 'compra']) {
      await queryRunner.query(`DROP INDEX "public"."uq_${tabla}_clave_envio"`);
      await queryRunner.query(
        `ALTER TABLE "${tabla}" DROP COLUMN "clave_envio"`,
      );
    }
  }
}
