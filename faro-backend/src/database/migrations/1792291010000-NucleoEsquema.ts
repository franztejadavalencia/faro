import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * D5: el esquema del núcleo tal cual `architecture.md` §7 (decisiones 165 a 180): existencias,
 * lotes, kardex, ajustes, compras, ventas, gastos y asientos, con sus `CHECK`s, únicos e índices.
 * Toda FK a una tabla de un negocio es **compuesta** con `id_negocio` (decisión 169); por eso
 * `sucursal`, `usuario`, `periodo` y `categoria_gasto` ganan `uq_<tabla>_negocio` y `cuenta`,
 * `uq_cuenta_referencia`. Las FK van después de todas las tablas, así que el orden de creación no
 * importa.
 *
 * Triggers (al final de `up`): solo inserción en detalles, kardex y asientos (`fn_solo_insercion`,
 * B3); solo anulación en las cabeceras (`fn_documento_solo_anulacion`, decisión 174); y el cuadre
 * del asiento al `COMMIT` (`fn_asiento_cuadrado`, constraint trigger diferido, decisión 171). El
 * borrador salió de `migration:generate` y se revisó a mano; los triggers no los ve TypeORM.
 */
export class NucleoEsquema1792291010000 implements MigrationInterface {
  name = 'NucleoEsquema1792291010000';

  /** Tablas de solo inserción (decisiones 36 y 174). */
  private static readonly SOLO_INSERCION = [
    'ajuste_inventario_detalle',
    'compra_detalle',
    'venta_detalle',
    'kardex_movimiento',
    'asiento',
    'asiento_detalle',
  ];
  /** Cabeceras que solo se anulan (decisión 174). */
  private static readonly DOCUMENTOS = [
    'ajuste_inventario',
    'compra',
    'venta',
    'gasto',
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "venta" ("fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_estado" integer NOT NULL DEFAULT '1', "usuario_registro" integer, "usuario_modificacion" integer, "id_negocio" integer NOT NULL, "anulado" boolean NOT NULL DEFAULT false, "fecha_anulacion" TIMESTAMP WITH TIME ZONE, "usuario_anulacion" integer, "motivo_anulacion" character varying(500), "id_venta" SERIAL NOT NULL, "id_sucursal" integer NOT NULL, "numero" integer NOT NULL, "fecha" date NOT NULL, "tipo" character varying(10) NOT NULL, "id_usuario" integer NOT NULL, "id_regimen" integer NOT NULL, "medio_pago" character varying(10) NOT NULL, "clave_envio" uuid, "total_bruto" numeric(14,2) NOT NULL, "total_descuento" numeric(14,2) NOT NULL, "total_iva" numeric(14,2) NOT NULL, "total_it" numeric(14,2) NOT NULL, "total_neto" numeric(14,2) NOT NULL, "total_costo" numeric(14,2) NOT NULL, CONSTRAINT "ck_venta_neto" CHECK ("total_neto" = "total_bruto" - "total_descuento" - "total_iva" - "total_it"), CONSTRAINT "ck_venta_descuento" CHECK ("total_descuento" = 0), CONSTRAINT "ck_venta_totales" CHECK ("total_bruto" >= 0 AND "total_iva" >= 0 AND "total_it" >= 0 AND "total_neto" >= 0 AND "total_costo" >= 0), CONSTRAINT "ck_venta_medio_pago" CHECK ("medio_pago" IN ('EFECTIVO', 'BANCO')), CONSTRAINT "ck_venta_tipo" CHECK ("tipo" IN ('POS', 'RESUMEN')), CONSTRAINT "pk_venta" PRIMARY KEY ("id_venta"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_venta_clave_envio" ON "venta" ("id_negocio", "clave_envio") WHERE "clave_envio" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_venta_usuario" ON "venta" ("id_negocio", "id_usuario", "fecha") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_venta_fecha" ON "venta" ("id_negocio", "fecha") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_venta_negocio" ON "venta" ("id_venta", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_venta_numero" ON "venta" ("id_negocio", "numero") `,
    );
    await queryRunner.query(
      `CREATE TABLE "venta_detalle" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_venta_detalle" SERIAL NOT NULL, "id_venta" integer NOT NULL, "id_producto" integer NOT NULL, "cantidad" numeric(12,3) NOT NULL, "precio_unitario" numeric(14,4) NOT NULL, "bruto" numeric(14,2) NOT NULL, "descuento" numeric(14,2) NOT NULL, "iva" numeric(14,2) NOT NULL, "it" numeric(14,2) NOT NULL, "neto" numeric(14,2) NOT NULL, "costo" numeric(14,2) NOT NULL, CONSTRAINT "ck_venta_detalle_neto" CHECK ("neto" = "bruto" - "descuento" - "iva" - "it"), CONSTRAINT "ck_venta_detalle_descuento" CHECK ("descuento" = 0), CONSTRAINT "ck_venta_detalle_montos" CHECK ("precio_unitario" >= 0 AND "bruto" >= 0 AND "iva" >= 0 AND "it" >= 0 AND "neto" >= 0 AND "costo" >= 0), CONSTRAINT "ck_venta_detalle_cantidad" CHECK ("cantidad" > 0), CONSTRAINT "pk_venta_detalle" PRIMARY KEY ("id_venta_detalle"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_venta_detalle_negocio" ON "venta_detalle" ("id_venta_detalle", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_venta_detalle_producto" ON "venta_detalle" ("id_venta", "id_producto") `,
    );
    await queryRunner.query(
      `CREATE TABLE "compra" ("fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_estado" integer NOT NULL DEFAULT '1', "usuario_registro" integer, "usuario_modificacion" integer, "id_negocio" integer NOT NULL, "anulado" boolean NOT NULL DEFAULT false, "fecha_anulacion" TIMESTAMP WITH TIME ZONE, "usuario_anulacion" integer, "motivo_anulacion" character varying(500), "id_compra" SERIAL NOT NULL, "id_sucursal" integer NOT NULL, "numero" integer NOT NULL, "fecha" date NOT NULL, "id_proveedor" integer, "id_regimen" integer NOT NULL, "con_factura" boolean NOT NULL, "numero_factura" character varying(30), "medio_pago" character varying(10) NOT NULL, "total_bruto" numeric(14,2) NOT NULL, "total_descuento" numeric(14,2) NOT NULL, "total_iva" numeric(14,2) NOT NULL, "total_neto" numeric(14,2) NOT NULL, "observacion" character varying(500), CONSTRAINT "ck_compra_neto" CHECK ("total_neto" = "total_bruto" - "total_descuento" - "total_iva"), CONSTRAINT "ck_compra_descuento" CHECK ("total_descuento" = 0), CONSTRAINT "ck_compra_totales" CHECK ("total_bruto" >= 0 AND "total_iva" >= 0 AND "total_neto" >= 0), CONSTRAINT "ck_compra_medio_pago" CHECK ("medio_pago" IN ('EFECTIVO', 'BANCO')), CONSTRAINT "ck_compra_factura" CHECK ("con_factura" OR "numero_factura" IS NULL), CONSTRAINT "pk_compra" PRIMARY KEY ("id_compra"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_compra_fecha" ON "compra" ("id_negocio", "fecha") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_compra_negocio" ON "compra" ("id_compra", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_compra_numero" ON "compra" ("id_negocio", "numero") `,
    );
    await queryRunner.query(
      `CREATE TABLE "compra_detalle" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_compra_detalle" SERIAL NOT NULL, "id_compra" integer NOT NULL, "id_producto" integer NOT NULL, "cantidad" numeric(12,3) NOT NULL, "precio_unitario" numeric(14,4) NOT NULL, "bruto" numeric(14,2) NOT NULL, "descuento" numeric(14,2) NOT NULL, "iva" numeric(14,2) NOT NULL, "neto" numeric(14,2) NOT NULL, "costo_unitario" numeric(14,4) NOT NULL, CONSTRAINT "ck_compra_detalle_neto" CHECK ("neto" = "bruto" - "descuento" - "iva"), CONSTRAINT "ck_compra_detalle_descuento" CHECK ("descuento" = 0), CONSTRAINT "ck_compra_detalle_montos" CHECK ("precio_unitario" >= 0 AND "bruto" >= 0 AND "iva" >= 0 AND "neto" >= 0 AND "costo_unitario" >= 0), CONSTRAINT "ck_compra_detalle_cantidad" CHECK ("cantidad" > 0), CONSTRAINT "pk_compra_detalle" PRIMARY KEY ("id_compra_detalle"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_compra_detalle_negocio" ON "compra_detalle" ("id_compra_detalle", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_compra_detalle_producto" ON "compra_detalle" ("id_compra", "id_producto") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ajuste_inventario" ("fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_estado" integer NOT NULL DEFAULT '1', "usuario_registro" integer, "usuario_modificacion" integer, "id_negocio" integer NOT NULL, "anulado" boolean NOT NULL DEFAULT false, "fecha_anulacion" TIMESTAMP WITH TIME ZONE, "usuario_anulacion" integer, "motivo_anulacion" character varying(500), "id_ajuste_inventario" SERIAL NOT NULL, "id_sucursal" integer NOT NULL, "numero" integer NOT NULL, "fecha" date NOT NULL, "tipo" character varying(15) NOT NULL, "motivo" character varying(500) NOT NULL, CONSTRAINT "ck_ajuste_inventario_tipo" CHECK ("tipo" IN ('INICIAL', 'MERMA', 'ROTURA', 'VENCIMIENTO', 'CONTEO', 'SOBRANTE')), CONSTRAINT "pk_ajuste_inventario" PRIMARY KEY ("id_ajuste_inventario"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_ajuste_inventario_fecha" ON "ajuste_inventario" ("id_negocio", "fecha") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ajuste_inventario_negocio" ON "ajuste_inventario" ("id_ajuste_inventario", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ajuste_inventario_numero" ON "ajuste_inventario" ("id_negocio", "numero") `,
    );
    await queryRunner.query(
      `CREATE TABLE "ajuste_inventario_detalle" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_ajuste_inventario_detalle" SERIAL NOT NULL, "id_ajuste_inventario" integer NOT NULL, "id_producto" integer NOT NULL, "signo" smallint NOT NULL, "cantidad" numeric(12,3) NOT NULL, "costo_unitario" numeric(14,4) NOT NULL, "valor" numeric(14,2) NOT NULL, CONSTRAINT "ck_ajuste_inventario_detalle_valor" CHECK ("valor" >= 0), CONSTRAINT "ck_ajuste_inventario_detalle_costo" CHECK ("costo_unitario" >= 0), CONSTRAINT "ck_ajuste_inventario_detalle_cantidad" CHECK ("cantidad" > 0), CONSTRAINT "ck_ajuste_inventario_detalle_signo" CHECK ("signo" IN (1, -1)), CONSTRAINT "pk_ajuste_inventario_detalle" PRIMARY KEY ("id_ajuste_inventario_detalle"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ajuste_inventario_detalle_negocio" ON "ajuste_inventario_detalle" ("id_ajuste_inventario_detalle", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_ajuste_inventario_detalle_producto" ON "ajuste_inventario_detalle" ("id_ajuste_inventario", "id_producto") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lote" ("fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_estado" integer NOT NULL DEFAULT '1', "usuario_registro" integer, "usuario_modificacion" integer, "id_negocio" integer NOT NULL, "id_lote" SERIAL NOT NULL, "id_producto" integer NOT NULL, "id_sucursal" integer NOT NULL, "fecha" date NOT NULL, "id_compra_detalle" integer, "id_ajuste_inventario_detalle" integer, "cantidad_inicial" numeric(12,3) NOT NULL, "costo_unitario" numeric(14,4) NOT NULL, "valor_inicial" numeric(14,2) NOT NULL, "cantidad_saldo" numeric(12,3) NOT NULL, "valor_saldo" numeric(14,2) NOT NULL, CONSTRAINT "ck_lote_cero" CHECK ("cantidad_saldo" > 0 OR "valor_saldo" = 0), CONSTRAINT "ck_lote_valor_saldo" CHECK ("valor_saldo" BETWEEN 0 AND "valor_inicial"), CONSTRAINT "ck_lote_cantidad_saldo" CHECK ("cantidad_saldo" BETWEEN 0 AND "cantidad_inicial"), CONSTRAINT "ck_lote_valor_inicial" CHECK ("valor_inicial" >= 0), CONSTRAINT "ck_lote_costo_unitario" CHECK ("costo_unitario" >= 0), CONSTRAINT "ck_lote_cantidad_inicial" CHECK ("cantidad_inicial" > 0), CONSTRAINT "ck_lote_origen" CHECK (num_nonnulls("id_compra_detalle", "id_ajuste_inventario_detalle") = 1), CONSTRAINT "pk_lote" PRIMARY KEY ("id_lote"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_lote_consumo" ON "lote" ("id_producto", "id_sucursal", "fecha", "id_lote") WHERE "cantidad_saldo" > 0`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_lote_referencia" ON "lote" ("id_lote", "id_negocio", "id_producto", "id_sucursal") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_lote_negocio" ON "lote" ("id_lote", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE TABLE "kardex_movimiento" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_kardex_movimiento" SERIAL NOT NULL, "id_producto" integer NOT NULL, "id_sucursal" integer NOT NULL, "fecha" date NOT NULL, "tipo" character varying(7) NOT NULL, "id_compra_detalle" integer, "id_venta_detalle" integer, "id_ajuste_inventario_detalle" integer, "id_lote" integer, "id_kardex_movimiento_revertido" integer, "cantidad" numeric(12,3) NOT NULL, "costo_unitario" numeric(14,4) NOT NULL, "valor" numeric(14,2) NOT NULL, "saldo_cantidad" numeric(12,3) NOT NULL, "saldo_valor" numeric(14,2) NOT NULL, CONSTRAINT "ck_kardex_saldo_cero" CHECK ("saldo_cantidad" > 0 OR "saldo_valor" = 0), CONSTRAINT "ck_kardex_montos" CHECK ("cantidad" > 0 AND "costo_unitario" >= 0 AND "valor" >= 0 AND "saldo_cantidad" >= 0 AND "saldo_valor" >= 0), CONSTRAINT "ck_kardex_origen" CHECK (num_nonnulls("id_compra_detalle", "id_venta_detalle", "id_ajuste_inventario_detalle") = 1), CONSTRAINT "ck_kardex_tipo" CHECK ("tipo" IN ('ENTRADA', 'SALIDA')), CONSTRAINT "pk_kardex_movimiento" PRIMARY KEY ("id_kardex_movimiento"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_kardex_producto" ON "kardex_movimiento" ("id_producto", "id_sucursal", "fecha", "id_kardex_movimiento") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_kardex_revertido" ON "kardex_movimiento" ("id_kardex_movimiento_revertido") WHERE "id_kardex_movimiento_revertido" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_kardex_movimiento_negocio" ON "kardex_movimiento" ("id_kardex_movimiento", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE TABLE "existencia" ("fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_estado" integer NOT NULL DEFAULT '1', "usuario_registro" integer, "usuario_modificacion" integer, "id_negocio" integer NOT NULL, "id_existencia" SERIAL NOT NULL, "id_producto" integer NOT NULL, "id_sucursal" integer NOT NULL, "cantidad" numeric(12,3) NOT NULL DEFAULT '0', "valor" numeric(14,2) NOT NULL DEFAULT '0', "costo_promedio" numeric(14,4) NOT NULL DEFAULT '0', "fecha_ultimo_movimiento" date, CONSTRAINT "ck_existencia_promedio" CHECK ("cantidad" = 0 OR "costo_promedio" = round("valor" / "cantidad", 4)), CONSTRAINT "ck_existencia_cero" CHECK ("cantidad" > 0 OR "valor" = 0), CONSTRAINT "ck_existencia_costo_promedio" CHECK ("costo_promedio" >= 0), CONSTRAINT "ck_existencia_valor" CHECK ("valor" >= 0), CONSTRAINT "ck_existencia_cantidad" CHECK ("cantidad" >= 0), CONSTRAINT "pk_existencia" PRIMARY KEY ("id_existencia"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_existencia_sucursal" ON "existencia" ("id_negocio", "id_sucursal") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_existencia_negocio" ON "existencia" ("id_existencia", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_existencia" ON "existencia" ("id_producto", "id_sucursal") `,
    );
    await queryRunner.query(
      `CREATE TABLE "gasto" ("fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_modificacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_estado" integer NOT NULL DEFAULT '1', "usuario_registro" integer, "usuario_modificacion" integer, "id_negocio" integer NOT NULL, "anulado" boolean NOT NULL DEFAULT false, "fecha_anulacion" TIMESTAMP WITH TIME ZONE, "usuario_anulacion" integer, "motivo_anulacion" character varying(500), "id_gasto" SERIAL NOT NULL, "id_sucursal" integer NOT NULL, "numero" integer NOT NULL, "fecha" date NOT NULL, "id_categoria_gasto" integer NOT NULL, "descripcion" character varying(300) NOT NULL, "id_regimen" integer NOT NULL, "con_factura" boolean NOT NULL, "numero_factura" character varying(30), "medio_pago" character varying(10) NOT NULL, "bruto" numeric(14,2) NOT NULL, "iva" numeric(14,2) NOT NULL, "neto" numeric(14,2) NOT NULL, "es_recurrente" boolean NOT NULL DEFAULT false, "id_gasto_origen" integer, CONSTRAINT "ck_gasto_neto" CHECK ("neto" = "bruto" - "iva"), CONSTRAINT "ck_gasto_montos" CHECK ("bruto" > 0 AND "iva" >= 0 AND "neto" >= 0), CONSTRAINT "ck_gasto_medio_pago" CHECK ("medio_pago" IN ('EFECTIVO', 'BANCO')), CONSTRAINT "ck_gasto_factura" CHECK ("con_factura" OR "numero_factura" IS NULL), CONSTRAINT "pk_gasto" PRIMARY KEY ("id_gasto"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_gasto_origen" ON "gasto" ("id_gasto_origen") WHERE "id_gasto_origen" IS NOT NULL AND NOT "anulado"`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_gasto_fecha" ON "gasto" ("id_negocio", "fecha") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_gasto_negocio" ON "gasto" ("id_gasto", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_gasto_numero" ON "gasto" ("id_negocio", "numero") `,
    );
    await queryRunner.query(
      `CREATE TABLE "asiento" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_asiento" SERIAL NOT NULL, "numero" integer NOT NULL, "fecha" date NOT NULL, "glosa" character varying(300) NOT NULL, "tipo" character varying(12) NOT NULL, "id_compra" integer, "id_venta" integer, "id_gasto" integer, "id_ajuste_inventario" integer, "id_asiento_revertido" integer, CONSTRAINT "ck_asiento_reversion" CHECK (("tipo" = 'REVERSION') = ("id_asiento_revertido" IS NOT NULL)), CONSTRAINT "ck_asiento_documento" CHECK (("tipo" = 'MANUAL' AND num_nonnulls("id_compra", "id_venta", "id_gasto", "id_ajuste_inventario") = 0) OR ("tipo" <> 'MANUAL' AND num_nonnulls("id_compra", "id_venta", "id_gasto", "id_ajuste_inventario") = 1)), CONSTRAINT "ck_asiento_tipo" CHECK ("tipo" IN ('AUTOMATICO', 'REVERSION', 'MANUAL')), CONSTRAINT "ck_asiento_numero" CHECK ("numero" > 0), CONSTRAINT "pk_asiento" PRIMARY KEY ("id_asiento"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_asiento_fecha" ON "asiento" ("id_negocio", "fecha", "numero") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_ajuste_inventario_automatico" ON "asiento" ("id_ajuste_inventario") WHERE "tipo" = 'AUTOMATICO'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_gasto_automatico" ON "asiento" ("id_gasto") WHERE "tipo" = 'AUTOMATICO'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_venta_automatico" ON "asiento" ("id_venta") WHERE "tipo" = 'AUTOMATICO'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_compra_automatico" ON "asiento" ("id_compra") WHERE "tipo" = 'AUTOMATICO'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_revertido" ON "asiento" ("id_asiento_revertido") WHERE "id_asiento_revertido" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_negocio" ON "asiento" ("id_asiento", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_asiento_numero" ON "asiento" ("id_negocio", "numero") `,
    );
    await queryRunner.query(
      `CREATE TABLE "asiento_detalle" ("id_negocio" integer NOT NULL, "fecha_registro" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_registro" integer, "id_asiento_detalle" SERIAL NOT NULL, "id_asiento" integer NOT NULL, "id_cuenta" integer NOT NULL, "usa_auxiliar_producto" boolean NOT NULL, "id_producto" integer, "debe" numeric(14,2) NOT NULL DEFAULT '0', "haber" numeric(14,2) NOT NULL DEFAULT '0', CONSTRAINT "ck_asiento_detalle_auxiliar" CHECK ("usa_auxiliar_producto" = ("id_producto" IS NOT NULL)), CONSTRAINT "ck_asiento_detalle_monto" CHECK (("debe" > 0 AND "haber" = 0) OR ("haber" > 0 AND "debe" = 0)), CONSTRAINT "pk_asiento_detalle" PRIMARY KEY ("id_asiento_detalle"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_asiento_detalle_cuenta" ON "asiento_detalle" ("id_negocio", "id_cuenta", "id_producto") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_asiento_detalle_asiento" ON "asiento_detalle" ("id_asiento") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_sucursal_negocio" ON "sucursal" ("id_sucursal", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_usuario_negocio" ON "usuario" ("id_usuario", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_periodo_negocio" ON "periodo" ("id_periodo", "id_negocio") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_cuenta_referencia" ON "cuenta" ("id_cuenta", "id_negocio", "usa_auxiliar_producto") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_categoria_gasto_negocio" ON "categoria_gasto" ("id_categoria_gasto", "id_negocio") `,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" ADD CONSTRAINT "fk_venta_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" ADD CONSTRAINT "fk_venta_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" ADD CONSTRAINT "fk_venta_usuario" FOREIGN KEY ("id_usuario", "id_negocio") REFERENCES "usuario"("id_usuario","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" ADD CONSTRAINT "fk_venta_regimen" FOREIGN KEY ("id_regimen") REFERENCES "regimen_tributario"("id_regimen") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta_detalle" ADD CONSTRAINT "fk_venta_detalle_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta_detalle" ADD CONSTRAINT "fk_venta_detalle_venta" FOREIGN KEY ("id_venta", "id_negocio") REFERENCES "venta"("id_venta","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta_detalle" ADD CONSTRAINT "fk_venta_detalle_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" ADD CONSTRAINT "fk_compra_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" ADD CONSTRAINT "fk_compra_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" ADD CONSTRAINT "fk_compra_proveedor" FOREIGN KEY ("id_proveedor", "id_negocio") REFERENCES "proveedor"("id_proveedor","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" ADD CONSTRAINT "fk_compra_regimen" FOREIGN KEY ("id_regimen") REFERENCES "regimen_tributario"("id_regimen") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra_detalle" ADD CONSTRAINT "fk_compra_detalle_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra_detalle" ADD CONSTRAINT "fk_compra_detalle_compra" FOREIGN KEY ("id_compra", "id_negocio") REFERENCES "compra"("id_compra","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra_detalle" ADD CONSTRAINT "fk_compra_detalle_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario" ADD CONSTRAINT "fk_ajuste_inventario_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario" ADD CONSTRAINT "fk_ajuste_inventario_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario_detalle" ADD CONSTRAINT "fk_ajuste_inventario_detalle_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario_detalle" ADD CONSTRAINT "fk_ajuste_inventario_detalle_ajuste" FOREIGN KEY ("id_ajuste_inventario", "id_negocio") REFERENCES "ajuste_inventario"("id_ajuste_inventario","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario_detalle" ADD CONSTRAINT "fk_ajuste_inventario_detalle_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" ADD CONSTRAINT "fk_lote_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" ADD CONSTRAINT "fk_lote_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" ADD CONSTRAINT "fk_lote_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" ADD CONSTRAINT "fk_lote_compra_detalle" FOREIGN KEY ("id_compra_detalle", "id_negocio") REFERENCES "compra_detalle"("id_compra_detalle","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" ADD CONSTRAINT "fk_lote_ajuste_inventario_detalle" FOREIGN KEY ("id_ajuste_inventario_detalle", "id_negocio") REFERENCES "ajuste_inventario_detalle"("id_ajuste_inventario_detalle","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_compra_detalle" FOREIGN KEY ("id_compra_detalle", "id_negocio") REFERENCES "compra_detalle"("id_compra_detalle","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_venta_detalle" FOREIGN KEY ("id_venta_detalle", "id_negocio") REFERENCES "venta_detalle"("id_venta_detalle","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_ajuste_inventario_detalle" FOREIGN KEY ("id_ajuste_inventario_detalle", "id_negocio") REFERENCES "ajuste_inventario_detalle"("id_ajuste_inventario_detalle","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_lote" FOREIGN KEY ("id_lote", "id_negocio", "id_producto", "id_sucursal") REFERENCES "lote"("id_lote","id_negocio","id_producto","id_sucursal") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" ADD CONSTRAINT "fk_kardex_movimiento_revertido" FOREIGN KEY ("id_kardex_movimiento_revertido", "id_negocio") REFERENCES "kardex_movimiento"("id_kardex_movimiento","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "existencia" ADD CONSTRAINT "fk_existencia_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "existencia" ADD CONSTRAINT "fk_existencia_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "existencia" ADD CONSTRAINT "fk_existencia_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" ADD CONSTRAINT "fk_gasto_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" ADD CONSTRAINT "fk_gasto_sucursal" FOREIGN KEY ("id_sucursal", "id_negocio") REFERENCES "sucursal"("id_sucursal","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" ADD CONSTRAINT "fk_gasto_categoria_gasto" FOREIGN KEY ("id_categoria_gasto", "id_negocio") REFERENCES "categoria_gasto"("id_categoria_gasto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" ADD CONSTRAINT "fk_gasto_regimen" FOREIGN KEY ("id_regimen") REFERENCES "regimen_tributario"("id_regimen") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" ADD CONSTRAINT "fk_gasto_origen" FOREIGN KEY ("id_gasto_origen", "id_negocio") REFERENCES "gasto"("id_gasto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" ADD CONSTRAINT "fk_asiento_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" ADD CONSTRAINT "fk_asiento_compra" FOREIGN KEY ("id_compra", "id_negocio") REFERENCES "compra"("id_compra","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" ADD CONSTRAINT "fk_asiento_venta" FOREIGN KEY ("id_venta", "id_negocio") REFERENCES "venta"("id_venta","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" ADD CONSTRAINT "fk_asiento_gasto" FOREIGN KEY ("id_gasto", "id_negocio") REFERENCES "gasto"("id_gasto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" ADD CONSTRAINT "fk_asiento_ajuste_inventario" FOREIGN KEY ("id_ajuste_inventario", "id_negocio") REFERENCES "ajuste_inventario"("id_ajuste_inventario","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" ADD CONSTRAINT "fk_asiento_revertido" FOREIGN KEY ("id_asiento_revertido", "id_negocio") REFERENCES "asiento"("id_asiento","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" ADD CONSTRAINT "fk_asiento_detalle_negocio" FOREIGN KEY ("id_negocio") REFERENCES "negocio"("id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" ADD CONSTRAINT "fk_asiento_detalle_asiento" FOREIGN KEY ("id_asiento", "id_negocio") REFERENCES "asiento"("id_asiento","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" ADD CONSTRAINT "fk_asiento_detalle_cuenta" FOREIGN KEY ("id_cuenta", "id_negocio", "usa_auxiliar_producto") REFERENCES "cuenta"("id_cuenta","id_negocio","usa_auxiliar_producto") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" ADD CONSTRAINT "fk_asiento_detalle_producto" FOREIGN KEY ("id_producto", "id_negocio") REFERENCES "producto"("id_producto","id_negocio") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    // --- Triggers (TypeORM no los ve; no cuentan para «No changes») ---
    for (const tabla of NucleoEsquema1792291010000.SOLO_INSERCION) {
      await queryRunner.query(
        `CREATE TRIGGER tr_${tabla}_solo_insercion BEFORE UPDATE OR DELETE ON "${tabla}" FOR EACH ROW EXECUTE FUNCTION fn_solo_insercion()`,
      );
    }
    await queryRunner.query(`
            CREATE FUNCTION fn_documento_solo_anulacion() RETURNS trigger
            LANGUAGE plpgsql AS $$
            DECLARE
              -- Lo único que escribe anularRegistro (y la auditoría del subscriber).
              campos text[] := ARRAY['anulado', 'fecha_anulacion', 'usuario_anulacion',
                'motivo_anulacion', 'fecha_modificacion', 'usuario_modificacion'];
            BEGIN
              IF TG_OP = 'DELETE' THEN
                RAISE EXCEPTION 'El documento de % no se borra: se anula.', TG_TABLE_NAME
                  USING ERRCODE = 'restrict_violation';
              END IF;
              IF OLD.anulado OR NOT NEW.anulado
                 OR (to_jsonb(NEW) - campos) <> (to_jsonb(OLD) - campos) THEN
                RAISE EXCEPTION 'El documento de % no se edita: solo se anula, una vez.', TG_TABLE_NAME
                  USING ERRCODE = 'restrict_violation';
              END IF;
              RETURN NEW;
            END;
            $$
        `);
    for (const tabla of NucleoEsquema1792291010000.DOCUMENTOS) {
      await queryRunner.query(
        `CREATE TRIGGER tr_${tabla}_solo_anulacion BEFORE UPDATE OR DELETE ON "${tabla}" FOR EACH ROW EXECUTE FUNCTION fn_documento_solo_anulacion()`,
      );
    }
    // SQLSTATE por defecto (P0001 → 500): check_violation (23514) se respondería 400.
    await queryRunner.query(`
            CREATE FUNCTION fn_asiento_cuadrado() RETURNS trigger
            LANGUAGE plpgsql AS $$
            DECLARE
              lineas integer;
              total_debe numeric;
              total_haber numeric;
            BEGIN
              SELECT count(*), coalesce(sum(debe), 0), coalesce(sum(haber), 0)
                INTO lineas, total_debe, total_haber
                FROM asiento_detalle WHERE id_asiento = NEW.id_asiento;
              IF lineas < 2 OR total_debe <> total_haber THEN
                RAISE EXCEPTION 'El asiento % no cuadra: % líneas, debe %, haber %.',
                  NEW.id_asiento, lineas, total_debe, total_haber;
              END IF;
              RETURN NULL;
            END;
            $$
        `);
    await queryRunner.query(
      `CREATE CONSTRAINT TRIGGER tr_asiento_cuadrado AFTER INSERT ON "asiento" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_asiento_cuadrado()`,
    );
    await queryRunner.query(
      `CREATE CONSTRAINT TRIGGER tr_asiento_detalle_cuadrado AFTER INSERT ON "asiento_detalle" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_asiento_cuadrado()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER tr_asiento_detalle_cuadrado ON "asiento_detalle"`,
    );
    await queryRunner.query(`DROP TRIGGER tr_asiento_cuadrado ON "asiento"`);
    await queryRunner.query(`DROP FUNCTION fn_asiento_cuadrado()`);
    for (const tabla of NucleoEsquema1792291010000.DOCUMENTOS) {
      await queryRunner.query(
        `DROP TRIGGER tr_${tabla}_solo_anulacion ON "${tabla}"`,
      );
    }
    await queryRunner.query(`DROP FUNCTION fn_documento_solo_anulacion()`);
    // fn_solo_insercion es de B3: solo se quitan sus triggers.
    for (const tabla of NucleoEsquema1792291010000.SOLO_INSERCION) {
      await queryRunner.query(
        `DROP TRIGGER tr_${tabla}_solo_insercion ON "${tabla}"`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" DROP CONSTRAINT "fk_asiento_detalle_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" DROP CONSTRAINT "fk_asiento_detalle_cuenta"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" DROP CONSTRAINT "fk_asiento_detalle_asiento"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento_detalle" DROP CONSTRAINT "fk_asiento_detalle_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" DROP CONSTRAINT "fk_asiento_revertido"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" DROP CONSTRAINT "fk_asiento_ajuste_inventario"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" DROP CONSTRAINT "fk_asiento_gasto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" DROP CONSTRAINT "fk_asiento_venta"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" DROP CONSTRAINT "fk_asiento_compra"`,
    );
    await queryRunner.query(
      `ALTER TABLE "asiento" DROP CONSTRAINT "fk_asiento_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" DROP CONSTRAINT "fk_gasto_origen"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" DROP CONSTRAINT "fk_gasto_regimen"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" DROP CONSTRAINT "fk_gasto_categoria_gasto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" DROP CONSTRAINT "fk_gasto_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gasto" DROP CONSTRAINT "fk_gasto_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "existencia" DROP CONSTRAINT "fk_existencia_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "existencia" DROP CONSTRAINT "fk_existencia_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "existencia" DROP CONSTRAINT "fk_existencia_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_revertido"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_lote"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_ajuste_inventario_detalle"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_venta_detalle"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_compra_detalle"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "kardex_movimiento" DROP CONSTRAINT "fk_kardex_movimiento_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" DROP CONSTRAINT "fk_lote_ajuste_inventario_detalle"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" DROP CONSTRAINT "fk_lote_compra_detalle"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" DROP CONSTRAINT "fk_lote_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" DROP CONSTRAINT "fk_lote_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lote" DROP CONSTRAINT "fk_lote_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario_detalle" DROP CONSTRAINT "fk_ajuste_inventario_detalle_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario_detalle" DROP CONSTRAINT "fk_ajuste_inventario_detalle_ajuste"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario_detalle" DROP CONSTRAINT "fk_ajuste_inventario_detalle_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario" DROP CONSTRAINT "fk_ajuste_inventario_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ajuste_inventario" DROP CONSTRAINT "fk_ajuste_inventario_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra_detalle" DROP CONSTRAINT "fk_compra_detalle_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra_detalle" DROP CONSTRAINT "fk_compra_detalle_compra"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra_detalle" DROP CONSTRAINT "fk_compra_detalle_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" DROP CONSTRAINT "fk_compra_regimen"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" DROP CONSTRAINT "fk_compra_proveedor"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" DROP CONSTRAINT "fk_compra_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compra" DROP CONSTRAINT "fk_compra_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta_detalle" DROP CONSTRAINT "fk_venta_detalle_producto"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta_detalle" DROP CONSTRAINT "fk_venta_detalle_venta"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta_detalle" DROP CONSTRAINT "fk_venta_detalle_negocio"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" DROP CONSTRAINT "fk_venta_regimen"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" DROP CONSTRAINT "fk_venta_usuario"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" DROP CONSTRAINT "fk_venta_sucursal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "venta" DROP CONSTRAINT "fk_venta_negocio"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_categoria_gasto_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."uq_cuenta_referencia"`);
    await queryRunner.query(`DROP INDEX "public"."uq_periodo_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."uq_usuario_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."uq_sucursal_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."ix_asiento_detalle_asiento"`);
    await queryRunner.query(`DROP INDEX "public"."ix_asiento_detalle_cuenta"`);
    await queryRunner.query(`DROP TABLE "asiento_detalle"`);
    await queryRunner.query(`DROP INDEX "public"."uq_asiento_numero"`);
    await queryRunner.query(`DROP INDEX "public"."uq_asiento_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."uq_asiento_revertido"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_asiento_compra_automatico"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_asiento_venta_automatico"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_asiento_gasto_automatico"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_asiento_ajuste_inventario_automatico"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_asiento_fecha"`);
    await queryRunner.query(`DROP TABLE "asiento"`);
    await queryRunner.query(`DROP INDEX "public"."uq_gasto_numero"`);
    await queryRunner.query(`DROP INDEX "public"."uq_gasto_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."ix_gasto_fecha"`);
    await queryRunner.query(`DROP INDEX "public"."uq_gasto_origen"`);
    await queryRunner.query(`DROP TABLE "gasto"`);
    await queryRunner.query(`DROP INDEX "public"."uq_existencia"`);
    await queryRunner.query(`DROP INDEX "public"."uq_existencia_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."ix_existencia_sucursal"`);
    await queryRunner.query(`DROP TABLE "existencia"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_kardex_movimiento_negocio"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_kardex_revertido"`);
    await queryRunner.query(`DROP INDEX "public"."ix_kardex_producto"`);
    await queryRunner.query(`DROP TABLE "kardex_movimiento"`);
    await queryRunner.query(`DROP INDEX "public"."uq_lote_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."uq_lote_referencia"`);
    await queryRunner.query(`DROP INDEX "public"."ix_lote_consumo"`);
    await queryRunner.query(`DROP TABLE "lote"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_ajuste_inventario_detalle_producto"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_ajuste_inventario_detalle_negocio"`,
    );
    await queryRunner.query(`DROP TABLE "ajuste_inventario_detalle"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_ajuste_inventario_numero"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_ajuste_inventario_negocio"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_ajuste_inventario_fecha"`);
    await queryRunner.query(`DROP TABLE "ajuste_inventario"`);
    await queryRunner.query(`DROP INDEX "public"."uq_compra_detalle_producto"`);
    await queryRunner.query(`DROP INDEX "public"."uq_compra_detalle_negocio"`);
    await queryRunner.query(`DROP TABLE "compra_detalle"`);
    await queryRunner.query(`DROP INDEX "public"."uq_compra_numero"`);
    await queryRunner.query(`DROP INDEX "public"."uq_compra_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."ix_compra_fecha"`);
    await queryRunner.query(`DROP TABLE "compra"`);
    await queryRunner.query(`DROP INDEX "public"."uq_venta_detalle_producto"`);
    await queryRunner.query(`DROP INDEX "public"."uq_venta_detalle_negocio"`);
    await queryRunner.query(`DROP TABLE "venta_detalle"`);
    await queryRunner.query(`DROP INDEX "public"."uq_venta_numero"`);
    await queryRunner.query(`DROP INDEX "public"."uq_venta_negocio"`);
    await queryRunner.query(`DROP INDEX "public"."ix_venta_fecha"`);
    await queryRunner.query(`DROP INDEX "public"."ix_venta_usuario"`);
    await queryRunner.query(`DROP INDEX "public"."uq_venta_clave_envio"`);
    await queryRunner.query(`DROP TABLE "venta"`);
  }
}
