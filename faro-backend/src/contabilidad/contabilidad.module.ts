import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { AsientoDetalle } from './entities/asiento-detalle.entity';
import { Asiento } from './entities/asiento.entity';
import { Cuenta } from './entities/cuenta.entity';
import { AsientoService } from './services/asiento.service';

/**
 * Plan de cuentas y asientos (esquema en D5). `AsientoService` (D6) registra y revierte los
 * asientos de los documentos de D8 a D11 dentro de su transacción.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Cuenta, Asiento, AsientoDetalle]),
    PlataformaModule,
  ],
  providers: [AsientoService],
  exports: [TypeOrmModule, AsientoService],
})
export class ContabilidadModule {}
