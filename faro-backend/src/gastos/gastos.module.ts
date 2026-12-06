import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { CategoriaGastoController } from './controllers/categoria-gasto.controller';
import { GastoController } from './controllers/gasto.controller';
import { CategoriaGasto } from './entities/categoria-gasto.entity';
import { Gasto } from './entities/gasto.entity';
import { CategoriaGastoService } from './services/categoria-gasto.service';
import { GastoService } from './services/gasto.service';

/**
 * Gastos indirectos: las categorías (D2, cada una con su subcuenta 5.2.1.NN) y los gastos con su
 * asiento y la copia de recurrentes (D11).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([CategoriaGasto, Gasto]),
    ContabilidadModule,
    PlataformaModule,
    SeguridadModule,
  ],
  controllers: [CategoriaGastoController, GastoController],
  providers: [CategoriaGastoService, GastoService],
  exports: [TypeOrmModule, CategoriaGastoService],
})
export class GastosModule {}
