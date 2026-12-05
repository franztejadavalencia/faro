import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AjusteInventarioDetalle } from './entities/ajuste-inventario-detalle.entity';
import { AjusteInventario } from './entities/ajuste-inventario.entity';
import { Existencia } from './entities/existencia.entity';
import { KardexMovimiento } from './entities/kardex-movimiento.entity';
import { Lote } from './entities/lote.entity';

/** Inventario: en D5, solo el esquema (existencias, lotes, kardex y ajustes); los servicios llegan en D7 y D8. */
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
  exports: [TypeOrmModule],
})
export class InventarioModule {}
