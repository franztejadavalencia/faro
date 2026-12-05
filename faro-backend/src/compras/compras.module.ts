import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompraDetalle } from './entities/compra-detalle.entity';
import { Compra } from './entities/compra.entity';

/** Compras: en D5, solo el esquema; el servicio llega en D9. */
@Module({
  imports: [TypeOrmModule.forFeature([Compra, CompraDetalle])],
  exports: [TypeOrmModule],
})
export class ComprasModule {}
