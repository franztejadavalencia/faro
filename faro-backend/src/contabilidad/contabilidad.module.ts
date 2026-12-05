import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cuenta } from './entities/cuenta.entity';

/** Plan de cuentas. Los asientos y su servicio llegan con D3. */
@Module({
  imports: [TypeOrmModule.forFeature([Cuenta])],
  exports: [TypeOrmModule],
})
export class ContabilidadModule {}
