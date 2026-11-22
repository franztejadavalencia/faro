import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D1: `negocio` completo, `sucursal`, `regimen_tributario` (con su semilla),
 * `negocio_regimen`, `periodo` y `correlativo`.
 *
 * Los negocios que ya existen (los de prueba en `faro_dev`) se rellenan con
 * `PPP` y el día 1 del mes de su `fecha_registro` en La Paz (D1, respuesta 1);
 * después `metodo_valuacion` queda sin valor por defecto, para que el registro
 * (D2) tenga que elegirlo.
 */
export class PlataformaNegocio1792291007000 implements MigrationInterface {
  name = 'PlataformaNegocio1792291007000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // negocio
    await queryRunner.query(
      `ALTER TABLE "negocio" ADD "nit" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ADD "metodo_valuacion" character varying(10) NOT NULL DEFAULT 'PPP'`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ALTER COLUMN "metodo_valuacion" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ADD "criterio_prorrateo" character varying(20) NOT NULL DEFAULT 'PORCENTAJE_VENTAS'`,
    );
    await queryRunner.query(`ALTER TABLE "negocio" ADD "fecha_inicio" date`);
    await queryRunner.query(
      `UPDATE "negocio" SET "fecha_inicio" = date_trunc('month', "fecha_registro" AT TIME ZONE 'America/La_Paz')::date`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ALTER COLUMN "fecha_inicio" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ADD CONSTRAINT "ck_negocio_metodo_valuacion" CHECK ("metodo_valuacion" IN ('PPP', 'PEPS'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ADD CONSTRAINT "ck_negocio_criterio_prorrateo" CHECK ("criterio_prorrateo" IN ('PORCENTAJE_VENTAS', 'UNIDADES', 'MANUAL_LINEA'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" ADD CONSTRAINT "ck_negocio_fecha_inicio_dia_1" CHECK (EXTRACT(day FROM "fecha_inicio") = 1)`,
    );

    // sucursal
    await queryRunner.query(`
      CREATE TABLE "sucursal" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,
        "id_sucursal" SERIAL NOT NULL,
        "nombre" character varying(100) NOT NULL,
        "direccion" character varying(200),
        "es_principal" boolean NOT NULL DEFAULT false,
        CONSTRAINT "pk_sucursal" PRIMARY KEY ("id_sucursal")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_sucursal_principal" ON "sucursal" ("id_negocio") WHERE es_principal AND id_estado = 1`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_sucursal_nombre" ON "sucursal" ("id_negocio", lower("nombre")) WHERE id_estado = 1`,
    );
    await queryRunner.query(
      `ALTER TABLE "sucursal" ADD CONSTRAINT "fk_sucursal_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // regimen_tributario (catálogo global) y su semilla
    await queryRunner.query(`
      CREATE TABLE "regimen_tributario" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_regimen" SERIAL NOT NULL,
        "codigo" character varying(20) NOT NULL,
        "nombre" character varying(100) NOT NULL,
        "factura" boolean NOT NULL,
        "tasa_iva" numeric(5,4) NOT NULL,
        "tasa_it" numeric(5,4) NOT NULL,
        CONSTRAINT "ck_regimen_tributario_tasas" CHECK ("tasa_iva" >= 0 AND "tasa_iva" < 1 AND "tasa_it" >= 0 AND "tasa_it" < 1),
        CONSTRAINT "ck_regimen_tributario_sin_factura" CHECK ("factura" OR ("tasa_iva" = 0 AND "tasa_it" = 0)),
        CONSTRAINT "pk_regimen_tributario" PRIMARY KEY ("id_regimen")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_regimen_tributario_codigo" ON "regimen_tributario" ("codigo")`,
    );
    await queryRunner.query(`
      INSERT INTO "regimen_tributario" ("codigo", "nombre", "factura", "tasa_iva", "tasa_it") VALUES
        ('GENERAL', 'Régimen General', true, 0.1300, 0.0300),
        ('SIMPLIFICADO', 'Régimen Simplificado', false, 0.0000, 0.0000)
    `);

    // negocio_regimen
    await queryRunner.query(`
      CREATE TABLE "negocio_regimen" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,
        "id_negocio_regimen" SERIAL NOT NULL,
        "id_regimen" integer NOT NULL,
        "fecha_desde" date NOT NULL,
        CONSTRAINT "ck_negocio_regimen_dia_1" CHECK (EXTRACT(day FROM "fecha_desde") = 1),
        CONSTRAINT "pk_negocio_regimen" PRIMARY KEY ("id_negocio_regimen")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_negocio_regimen_fecha" ON "negocio_regimen" ("id_negocio", "fecha_desde")`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio_regimen" ADD CONSTRAINT "fk_negocio_regimen_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio_regimen" ADD CONSTRAINT "fk_negocio_regimen_regimen" FOREIGN KEY ("id_regimen") REFERENCES "regimen_tributario"("id_regimen") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // periodo
    await queryRunner.query(`
      CREATE TABLE "periodo" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,
        "id_periodo" SERIAL NOT NULL,
        "anio" smallint NOT NULL,
        "mes" smallint NOT NULL,
        "estado" character varying(10) NOT NULL DEFAULT 'ABIERTO',
        "fecha_cierre" TIMESTAMP WITH TIME ZONE,
        "usuario_cierre" integer,
        "fecha_reapertura" TIMESTAMP WITH TIME ZONE,
        "usuario_reapertura" integer,
        "motivo_reapertura" character varying(500),
        CONSTRAINT "ck_periodo_mes" CHECK ("mes" BETWEEN 1 AND 12),
        CONSTRAINT "ck_periodo_estado" CHECK ("estado" IN ('ABIERTO', 'CERRADO')),
        CONSTRAINT "ck_periodo_cierre" CHECK ("estado" = 'ABIERTO' OR "fecha_cierre" IS NOT NULL),
        CONSTRAINT "pk_periodo" PRIMARY KEY ("id_periodo")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_periodo_mes" ON "periodo" ("id_negocio", "anio", "mes")`,
    );
    await queryRunner.query(
      `ALTER TABLE "periodo" ADD CONSTRAINT "fk_periodo_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // correlativo
    await queryRunner.query(`
      CREATE TABLE "correlativo" (
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,
        "id_correlativo" SERIAL NOT NULL,
        "tipo_documento" character varying(30) NOT NULL,
        "ultimo_numero" integer NOT NULL DEFAULT '0',
        CONSTRAINT "ck_correlativo_tipo" CHECK ("tipo_documento" IN ('COMPRA', 'VENTA', 'GASTO', 'AJUSTE_INVENTARIO', 'ASIENTO')),
        CONSTRAINT "ck_correlativo_no_negativo" CHECK ("ultimo_numero" >= 0),
        CONSTRAINT "pk_correlativo" PRIMARY KEY ("id_correlativo")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_correlativo_tipo" ON "correlativo" ("id_negocio", "tipo_documento")`,
    );
    await queryRunner.query(
      `ALTER TABLE "correlativo" ADD CONSTRAINT "fk_correlativo_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "correlativo"`);
    await queryRunner.query(`DROP TABLE "periodo"`);
    await queryRunner.query(`DROP TABLE "negocio_regimen"`);
    await queryRunner.query(`DROP TABLE "regimen_tributario"`);
    await queryRunner.query(`DROP TABLE "sucursal"`);
    await queryRunner.query(
      `ALTER TABLE "negocio" DROP CONSTRAINT "ck_negocio_fecha_inicio_dia_1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" DROP CONSTRAINT "ck_negocio_criterio_prorrateo"`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" DROP CONSTRAINT "ck_negocio_metodo_valuacion"`,
    );
    await queryRunner.query(`ALTER TABLE "negocio" DROP COLUMN "fecha_inicio"`);
    await queryRunner.query(
      `ALTER TABLE "negocio" DROP COLUMN "criterio_prorrateo"`,
    );
    await queryRunner.query(
      `ALTER TABLE "negocio" DROP COLUMN "metodo_valuacion"`,
    );
    await queryRunner.query(`ALTER TABLE "negocio" DROP COLUMN "nit"`);
  }
}
