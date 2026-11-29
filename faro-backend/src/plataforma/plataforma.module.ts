import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NegocioController } from './controllers/negocio.controller';
import { RegimenTributarioController } from './controllers/regimen-tributario.controller';
import { Correlativo } from './entities/correlativo.entity';
import { NegocioRegimen } from './entities/negocio-regimen.entity';
import { Negocio } from './entities/negocio.entity';
import { Periodo } from './entities/periodo.entity';
import { RegimenTributario } from './entities/regimen-tributario.entity';
import { Sucursal } from './entities/sucursal.entity';
import { CorrelativoService } from './services/correlativo.service';
import { NegocioService } from './services/negocio.service';
import { PeriodoService } from './services/periodo.service';
import { RegimenService } from './services/regimen.service';
import { SucursalService } from './services/sucursal.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Negocio,
      Sucursal,
      RegimenTributario,
      NegocioRegimen,
      Periodo,
      Correlativo,
    ]),
  ],
  controllers: [NegocioController, RegimenTributarioController],
  providers: [
    PeriodoService,
    CorrelativoService,
    RegimenService,
    SucursalService,
    NegocioService,
  ],
  exports: [
    TypeOrmModule,
    PeriodoService,
    CorrelativoService,
    RegimenService,
    SucursalService,
  ],
})
export class PlataformaModule {}
