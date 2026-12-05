import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { CategoriaGastoController } from './controllers/categoria-gasto.controller';
import { CategoriaGasto } from './entities/categoria-gasto.entity';
import { Gasto } from './entities/gasto.entity';
import { CategoriaGastoService } from './services/categoria-gasto.service';

/** Gastos indirectos. En D2, solo las categorías (cada una con su subcuenta 5.2.1.NN). */
@Module({
  imports: [
    TypeOrmModule.forFeature([CategoriaGasto, Gasto]),
    ContabilidadModule,
  ],
  controllers: [CategoriaGastoController],
  providers: [CategoriaGastoService],
  exports: [TypeOrmModule, CategoriaGastoService],
})
export class GastosModule {}
