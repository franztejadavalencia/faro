import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VentaDetalle } from './entities/venta-detalle.entity';
import { Venta } from './entities/venta.entity';

/** Ventas: en D5, solo el esquema; el servicio llega en D10. */
@Module({
  imports: [TypeOrmModule.forFeature([Venta, VentaDetalle])],
  exports: [TypeOrmModule],
})
export class VentasModule {}
