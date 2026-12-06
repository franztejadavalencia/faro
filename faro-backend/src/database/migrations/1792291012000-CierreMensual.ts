import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D13 (decisiones 39, 175, 176 y 216 a 218): la foto de un mes cerrado. `resultado_mensual` (criterio de
 * prorrateo, G y lo sin asignar) y `resultado_mensual_producto` (el estado de resultados por producto
 * con su línea al cerrar), con FK compuestas (decisión 169). Sin trigger de solo inserción: la
 * reapertura las borra.
 */
export class CierreMensual1792291012000 implements MigrationInterface {
  name = 'CierreMensual1792291012000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "resultado_mensual" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_resultado_mensual" SERIAL NOT NULL, "id_periodo" integer NOT NULL, "criterio_prorrateo" character varying(20) NOT NULL, "gasto_total" numeric(14,2) NOT NULL, "gasto_sin_asignar" numeric(14,2) NOT NULL, CONSTRAINT "ck_resultado_mensual_gasto" CHECK ("gasto_total" >= 0 AND "gasto_sin_asignar" >= 0 AND "gasto_sin_asignar" <= "gasto_total"), CONSTRAINT "ck_resultado_mensual_criterio" CHECK ("criterio_prorrateo" IN ('PORCENTAJE_VENTAS', 'UNIDADES', 'MANUAL_LINEA')), CONSTRAINT "pk_resultado_mensual" PRIMARY KEY ("id_resultado_mensual"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_resultado_mensual_periodo" ON "resultado_mensual" ("id_periodo") `,
    );
    await queryRunner.query(
      `CREATE TABLE "resultado_mensual_producto" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_resultado_mensual_producto" SERIAL NOT NULL, "id_periodo" integer NOT NULL, "id_producto" integer NOT NULL, "id_linea" integer NOT NULL, "unidades" numeric(12,3) NOT NULL, "venta_neta" numeric(14,2) NOT NULL, "costo_venta" numeric(14,2) NOT NULL, "perdida_inventario" numeric(14,2) NOT NULL, "margen_contribucion" numeric(14,2) NOT NULL, "gasto_asignado" numeric(14,2) NOT NULL, "utilidad_neta" numeric(14,2) NOT NULL, CONSTRAINT "ck_resultado_producto_utilidad" CHECK ("utilidad_neta" = "margen_contribucion" - "gasto_asignado"), CONSTRAINT "ck_resultado_producto_margen" CHECK ("margen_contribucion" = "venta_neta" - "costo_venta" - "perdida_inventario"), CONSTRAINT "ck_resultado_producto_gasto" CHECK ("gasto_asignado" >= 0), CONSTRAINT "ck_resultado_producto_unidades" CHECK ("unidades" >= 0), CONSTRAINT "pk_resultado_mensual_producto" PRIMARY KEY ("id_resultado_mensual_producto"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_resultado_producto" ON "resultado_mensual_producto" ("id_negocio", "id_producto") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_resultado_producto" ON "resultado_mensual_producto" ("id_periodo", "id_producto") `,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual" ADD CONSTRAINT "fk_resultado_mensual_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual" ADD CONSTRAINT "fk_resultado_mensual_periodo" FOREIGN KEY ("id_periodo", "id_negocio") REFERENCES "periodo"("id_periodo","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" ADD CONSTRAINT "fk_resultado_producto_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" ADD CONSTRAINT "fk_resultado_producto_periodo" FOREIGN KEY ("id_periodo", "id_negocio") REFERENCES "periodo"("id_periodo","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" ADD CONSTRAINT "fk_resultado_producto_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" ADD CONSTRAINT "fk_resultado_producto_linea" FOREIGN KEY ("id_linea", "id_negocio") REFERENCES "linea"("id_linea","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" DROP CONSTRAINT "fk_resultado_producto_linea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" DROP CONSTRAINT "fk_resultado_producto_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" DROP CONSTRAINT "fk_resultado_producto_periodo"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual_producto" DROP CONSTRAINT "fk_resultado_producto_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual" DROP CONSTRAINT "fk_resultado_mensual_periodo"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resultado_mensual" DROP CONSTRAINT "fk_resultado_mensual_negocio"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_resultado_producto"`);
    await queryRunner.query(`DROP INDEX "public"."ix_resultado_producto"`);
    await queryRunner.query(`DROP TABLE "resultado_mensual_producto"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_resultado_mensual_periodo"`,
    );
    await queryRunner.query(`DROP TABLE "resultado_mensual"`);
  }
}
