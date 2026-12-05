import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AsientoDetalle } from './entities/asiento-detalle.entity';
import { Asiento } from './entities/asiento.entity';
import { Cuenta } from './entities/cuenta.entity';

/** Plan de cuentas y asientos (esquema en D5; `AsientoService` llega en D6). */
@Module({
  imports: [TypeOrmModule.forFeature([Cuenta, Asiento, AsientoDetalle])],
  exports: [TypeOrmModule],
})
export class ContabilidadModule {}
