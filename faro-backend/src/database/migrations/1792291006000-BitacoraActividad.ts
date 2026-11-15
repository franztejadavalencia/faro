import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * B9 (decisiones 114 y 115): `bitacora_actividad` (escrituras exitosas y todo
 * error ≥ 400, sin el cuerpo) y `bitacora.id_solicitud`.
 *
 * Sin FK a `negocio` ni `usuario` (B9, pregunta 2): escribir el registro nunca
 * debe fallar. De solo inserción con la `fn_solo_insercion()` de B3 (pregunta 3);
 * cuando se fije la retención (`architecture.md` §2), el borrado de lo viejo se
 * diseña con este trigger. `TRUNCATE` no lo dispara (lo usan los e2e).
 */
export class BitacoraActividad1792291006000 implements MigrationInterface {
  name = 'BitacoraActividad1792291006000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "bitacora_actividad" (
        "id_bitacora_actividad" SERIAL NOT NULL,
        "id_negocio" integer,
        "id_usuario" integer,
        "fecha" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "metodo" character varying(10) NOT NULL,
        "ruta" character varying(300) NOT NULL,
        "modulo" character varying(100),
        "opcion" character varying(30),
        "estado_http" integer NOT NULL,
        "ip" character varying(64),
        "id_solicitud" uuid NOT NULL,
        CONSTRAINT "pk_bitacora_actividad" PRIMARY KEY ("id_bitacora_actividad")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "ix_bitacora_actividad_negocio_fecha" ON "bitacora_actividad" ("id_negocio", "fecha")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_bitacora_actividad_usuario_fecha" ON "bitacora_actividad" ("id_usuario", "fecha")`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_bitacora_actividad_solicitud" ON "bitacora_actividad" ("id_solicitud")`,
    );
    await queryRunner.query(`
      CREATE TRIGGER tr_bitacora_actividad_solo_insercion
      BEFORE UPDATE OR DELETE ON "bitacora_actividad"
      FOR EACH ROW EXECUTE FUNCTION fn_solo_insercion()
    `);

    await queryRunner.query(`ALTER TABLE "bitacora" ADD "id_solicitud" uuid`);
    await queryRunner.query(
      `CREATE INDEX "ix_bitacora_solicitud" ON "bitacora" ("id_solicitud")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."ix_bitacora_solicitud"`);
    await queryRunner.query(
      `ALTER TABLE "bitacora" DROP COLUMN "id_solicitud"`,
    );
    await queryRunner.query(
      `DROP TRIGGER tr_bitacora_actividad_solo_insercion ON "bitacora_actividad"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_bitacora_actividad_solicitud"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_bitacora_actividad_usuario_fecha"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_bitacora_actividad_negocio_fecha"`,
    );
    await queryRunner.query(`DROP TABLE "bitacora_actividad"`);
  }
}
