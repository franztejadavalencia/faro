import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D4: catálogo (`linea`, `producto`, `proveedor`) y `prorrateo_linea` (decisión 143), tal como
 * lo diseñó D3 (`architecture.md` §7). Las FK entre tablas de un negocio son **compuestas**
 * `(id_x, id_negocio)` contra un único `uq_<tabla>_negocio` (decisión 169): la base no admite
 * una fila que apunte a otro negocio. `persona` gana `uq_persona_negocio`, destino de
 * `proveedor` (D4 y no D5, decisión 181).
 */
export class CatalogoBase1792291009000 implements MigrationInterface {
  name = 'CatalogoBase1792291009000';

  /** Columnas de `BaseEntity` + `id_negocio` (`BaseNegocioEntity`), en el orden de TypeORM. */
  private static readonly BASE = `
        "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id_estado" integer NOT NULL DEFAULT '1',
        "usuario_registro" integer,
        "usuario_modificacion" integer,
        "id_negocio" integer NOT NULL,`;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const q = (sql: string) => queryRunner.query(sql);
    const base = CatalogoBase1792291009000.BASE;

    await q(
      `CREATE UNIQUE INDEX "uq_persona_negocio" ON "persona" ("id_persona", "id_negocio")`,
    );

    await q(`
      CREATE TABLE "linea" (${base}
        "id_linea" SERIAL NOT NULL,
        "nombre" character varying(100) NOT NULL,
        CONSTRAINT "pk_linea" PRIMARY KEY ("id_linea")
      )
    `);
    await q(
      `CREATE UNIQUE INDEX "uq_linea_negocio" ON "linea" ("id_linea", "id_negocio")`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_linea_nombre" ON "linea" ("id_negocio", lower("nombre")) WHERE id_estado = 1`,
    );
    await q(
      `ALTER TABLE "linea" ADD CONSTRAINT "fk_linea_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await q(`
      CREATE TABLE "producto" (${base}
        "id_producto" SERIAL NOT NULL,
        "id_linea" integer NOT NULL,
        "codigo" character varying(30) NOT NULL,
        "nombre" character varying(150) NOT NULL,
        "unidad" character varying(10) NOT NULL DEFAULT 'UNIDAD',
        "precio_venta" numeric(14,2) NOT NULL,
        "stock_minimo" numeric(12,3) NOT NULL DEFAULT '0',
        CONSTRAINT "ck_producto_unidad" CHECK ("unidad" IN ('UNIDAD', 'KILOGRAMO', 'LITRO', 'METRO')),
        CONSTRAINT "ck_producto_precio_venta" CHECK ("precio_venta" >= 0),
        CONSTRAINT "ck_producto_stock_minimo" CHECK ("stock_minimo" >= 0),
        CONSTRAINT "pk_producto" PRIMARY KEY ("id_producto")
      )
    `);
    await q(
      `CREATE UNIQUE INDEX "uq_producto_negocio" ON "producto" ("id_producto", "id_negocio")`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_producto_codigo" ON "producto" ("id_negocio", lower("codigo")) WHERE id_estado = 1`,
    );
    await q(
      `CREATE INDEX "ix_producto_linea" ON "producto" ("id_negocio", "id_linea")`,
    );
    await q(
      `ALTER TABLE "producto" ADD CONSTRAINT "fk_producto_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await q(
      `ALTER TABLE "producto" ADD CONSTRAINT "fk_producto_linea" FOREIGN KEY ("id_linea", "id_negocio") REFERENCES "linea"("id_linea", "id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await q(`
      CREATE TABLE "proveedor" (${base}
        "id_proveedor" SERIAL NOT NULL,
        "id_persona" integer NOT NULL,
        "notas" character varying(500),
        CONSTRAINT "pk_proveedor" PRIMARY KEY ("id_proveedor")
      )
    `);
    await q(
      `CREATE UNIQUE INDEX "uq_proveedor_negocio" ON "proveedor" ("id_proveedor", "id_negocio")`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_proveedor_persona" ON "proveedor" ("id_negocio", "id_persona") WHERE id_estado = 1`,
    );
    await q(
      `ALTER TABLE "proveedor" ADD CONSTRAINT "fk_proveedor_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await q(
      `ALTER TABLE "proveedor" ADD CONSTRAINT "fk_proveedor_persona" FOREIGN KEY ("id_persona", "id_negocio") REFERENCES "persona"("id_persona", "id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    await q(`
      CREATE TABLE "prorrateo_linea" (${base}
        "id_prorrateo_linea" SERIAL NOT NULL,
        "id_linea" integer NOT NULL,
        "porcentaje" numeric(5,2) NOT NULL,
        CONSTRAINT "ck_prorrateo_linea_porcentaje" CHECK ("porcentaje" > 0 AND "porcentaje" <= 100),
        CONSTRAINT "pk_prorrateo_linea" PRIMARY KEY ("id_prorrateo_linea")
      )
    `);
    await q(
      `CREATE UNIQUE INDEX "uq_prorrateo_linea_negocio" ON "prorrateo_linea" ("id_prorrateo_linea", "id_negocio")`,
    );
    await q(
      `CREATE UNIQUE INDEX "uq_prorrateo_linea" ON "prorrateo_linea" ("id_negocio", "id_linea") WHERE id_estado = 1`,
    );
    await q(
      `ALTER TABLE "prorrateo_linea" ADD CONSTRAINT "fk_prorrateo_linea_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await q(
      `ALTER TABLE "prorrateo_linea" ADD CONSTRAINT "fk_prorrateo_linea_linea" FOREIGN KEY ("id_linea", "id_negocio") REFERENCES "linea"("id_linea", "id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "prorrateo_linea"`);
    await queryRunner.query(`DROP TABLE "proveedor"`);
    await queryRunner.query(`DROP TABLE "producto"`);
    await queryRunner.query(`DROP TABLE "linea"`);
    await queryRunner.query(`DROP INDEX "uq_persona_negocio"`);
  }
}
