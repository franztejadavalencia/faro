import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { CuadreController } from './controllers/cuadre.controller';
import { LibroController } from './controllers/libro.controller';
import { PlanCuentasController } from './controllers/plan-cuentas.controller';
import { AsientoDetalle } from './entities/asiento-detalle.entity';
import { Asiento } from './entities/asiento.entity';
import { Cuenta } from './entities/cuenta.entity';
import { AsientoService } from './services/asiento.service';
import { CuadreService } from './services/cuadre.service';
import { LibroService } from './services/libro.service';

/**
 * Plan de cuentas y asientos (esquema en D5). `AsientoService` (D6) registra y revierte los
 * asientos de los documentos de D8 a D11 dentro de su transacción. D12 suma las lecturas: plan de
 * cuentas, libro diario, libro mayor y el control de cuadre (`CuadreService`, que usa el cierre de
 * D13). No importa `InventarioModule`: el cuadre lee el kardex con SQL.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Cuenta, Asiento, AsientoDetalle]),
    PlataformaModule,
  ],
  controllers: [PlanCuentasController, LibroController, CuadreController],
  providers: [AsientoService, LibroService, CuadreService],
  exports: [TypeOrmModule, AsientoService, CuadreService],
})
export class ContabilidadModule {}
