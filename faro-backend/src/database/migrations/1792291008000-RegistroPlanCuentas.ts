import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D2: `cuenta` (plan de cuentas por negocio; los `CHECK` de asientos y su trigger son de D3) y
 * `categoria_gasto`, que cuelga de una subcuenta `5.2.1.NN`. Sin datos: el plan lo siembra el
 * registro por negocio (`crearPlanDeCuentasInicial`).
 */
export class RegistroPlanCuentas1792291008000 implements MigrationInterface {
  name = 'RegistroPlanCuentas1792291008000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "cuenta" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,
        "id_cuenta" SERIAL NOT NULL,
        "codigo" character varying(20) NOT NULL,
        "nombre" character varying(150) NOT NULL,
        "tipo" character varying(15) NOT NULL,
        "naturaleza" character varying(10) NOT NULL,
        "usa_auxiliar_producto" boolean NOT NULL DEFAULT false,
        "codigo_sistema" character varying(30),
        "id_cuenta_padre" integer,
        CONSTRAINT "ck_cuenta_tipo" CHECK ("tipo" IN ('ACTIVO', 'PASIVO', 'PATRIMONIO', 'INGRESO', 'COSTO', 'GASTO')),
        CONSTRAINT "ck_cuenta_naturaleza" CHECK ("naturaleza" IN ('DEUDORA', 'ACREEDORA')),
        CONSTRAINT "pk_cuenta" PRIMARY KEY ("id_cuenta")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_cuenta_codigo" ON "cuenta" ("id_negocio", "codigo")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_cuenta_codigo_sistema" ON "cuenta" ("id_negocio", "codigo_sistema") WHERE "codigo_sistema" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "cuenta" ADD CONSTRAINT "fk_cuenta_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cuenta" ADD CONSTRAINT "fk_cuenta_padre" FOREIGN KEY ("id_cuenta_padre") REFERENCES "cuenta"("id_cuenta") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await queryRunner.query(`
      CREATE TABLE "categoria_gasto" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,
        "id_categoria_gasto" SERIAL NOT NULL,
        "nombre" character varying(100) NOT NULL,
        "id_cuenta" integer NOT NULL,
        CONSTRAINT "pk_categoria_gasto" PRIMARY KEY ("id_categoria_gasto")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_categoria_gasto_nombre" ON "categoria_gasto" ("id_negocio", lower("nombre")) WHERE id_estado = 1`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_categoria_gasto_cuenta" ON "categoria_gasto" ("id_cuenta")`,
    );
    await queryRunner.query(
      `ALTER TABLE "categoria_gasto" ADD CONSTRAINT "fk_categoria_gasto_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "categoria_gasto" ADD CONSTRAINT "fk_categoria_gasto_cuenta" FOREIGN KEY ("id_cuenta") REFERENCES "cuenta"("id_cuenta") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "categoria_gasto"`);
    await queryRunner.query(`DROP TABLE "cuenta"`);
  }
}
