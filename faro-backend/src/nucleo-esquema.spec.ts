import { getMetadataArgsStorage } from 'typeorm';
import {
  BaseAnulableEntity,
  BaseEntity,
  BaseInmutableNegocioEntity,
  BaseNegocioEntity,
} from '@common/entities';
import { CompraDetalle } from '@compras/entities/compra-detalle.entity';
import { Compra } from '@compras/entities/compra.entity';
import { AsientoDetalle } from '@contabilidad/entities/asiento-detalle.entity';
import { Asiento } from '@contabilidad/entities/asiento.entity';
import { Gasto } from '@gastos/entities/gasto.entity';
import { AjusteInventarioDetalle } from '@inventario/entities/ajuste-inventario-detalle.entity';
import { AjusteInventario } from '@inventario/entities/ajuste-inventario.entity';
import { Existencia } from '@inventario/entities/existencia.entity';
import { KardexMovimiento } from '@inventario/entities/kardex-movimiento.entity';
import { Lote } from '@inventario/entities/lote.entity';
import { VentaDetalle } from '@ventas/entities/venta-detalle.entity';
import { Venta } from '@ventas/entities/venta.entity';

/**
 * Cada entidad del núcleo hereda la base de `architecture.md` §7 (decisión 168): las cabeceras se
 * anulan, los saldos cambian y los detalles, el kardex y los asientos no se actualizan nunca.
 */
describe('Bases de las entidades del núcleo (D5)', () => {
  it.each([Compra, Venta, Gasto, AjusteInventario])(
    '%p es anulable',
    (clase) => {
      expect(clase.prototype).toBeInstanceOf(BaseAnulableEntity);
    },
  );

  it.each([Existencia, Lote])('%p es de negocio (su saldo cambia)', (clase) => {
    expect(clase.prototype).toBeInstanceOf(BaseNegocioEntity);
    expect(clase.prototype).not.toBeInstanceOf(BaseAnulableEntity);
  });

  it.each([
    CompraDetalle,
    VentaDetalle,
    AjusteInventarioDetalle,
    KardexMovimiento,
    Asiento,
    AsientoDetalle,
  ])('%p es inmutable: sin id_estado ni columnas de modificación', (clase) => {
    expect(clase.prototype).toBeInstanceOf(BaseInmutableNegocioEntity);
    expect(clase.prototype).not.toBeInstanceOf(BaseEntity);
    const nombres = getMetadataArgsStorage()
      .columns.filter(
        (c) =>
          clase.prototype instanceof (c.target as never) || c.target === clase,
      )
      .map((c) => c.options.name);
    for (const prohibida of [
      'id_estado',
      'fecha_modificacion',
      'usuario_modificacion',
    ]) {
      expect(nombres).not.toContain(prohibida);
    }
  });
});
