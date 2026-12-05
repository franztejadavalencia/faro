import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { VariablesEntorno } from '../config/env.validation';
import { NegocioController } from './controllers/negocio.controller';
import { RegimenTributarioController } from './controllers/regimen-tributario.controller';
import { RegistroController } from './controllers/registro.controller';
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
import { RegistroService } from './services/registro.service';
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
    SeguridadModule,
    // El `ThrottlerGuard` solo va en `RegistroController` (decisión 92): el límite es del registro.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<VariablesEntorno, true>) => ({
        throttlers: [
          {
            ttl:
              config.get('REGISTRO_VENTANA_SEGUNDOS', { infer: true }) * 1000,
            limit: config.get('REGISTRO_LIMITE', { infer: true }),
          },
        ],
      }),
    }),
  ],
  controllers: [
    NegocioController,
    RegimenTributarioController,
    RegistroController,
  ],
  providers: [
    PeriodoService,
    CorrelativoService,
    RegimenService,
    SucursalService,
    NegocioService,
    RegistroService,
  ],
  exports: [
    TypeOrmModule,
    PeriodoService,
    CorrelativoService,
    RegimenService,
    SucursalService,
    RegistroService,
  ],
})
export class PlataformaModule {}
