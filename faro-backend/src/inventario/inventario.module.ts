import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AjusteInventarioDetalle } from './entities/ajuste-inventario-detalle.entity';
import { AjusteInventario } from './entities/ajuste-inventario.entity';
import { Existencia } from './entities/existencia.entity';
import { KardexMovimiento } from './entities/kardex-movimiento.entity';
import { Lote } from './entities/lote.entity';
import { InventarioService } from './services/inventario.service';

/**
 * Inventario: el esquema (D5) y `InventarioService` (D7), que mueve existencias, lotes y kardex
 * dentro de la transacción de los documentos de D8 a D10. Los ajustes llegan en D8.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Existencia,
      Lote,
      KardexMovimiento,
      AjusteInventario,
      AjusteInventarioDetalle,
    ]),
  ],
  providers: [InventarioService],
  exports: [TypeOrmModule, InventarioService],
})
export class InventarioModule {}
