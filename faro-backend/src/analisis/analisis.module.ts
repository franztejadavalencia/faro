import { Module } from '@nestjs/common';
import { CierreModule } from '@cierre/cierre.module';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { DashboardController } from './controllers/dashboard.controller';
import { EstadoResultadosController } from './controllers/estado-resultados.controller';
import { RankingController } from './controllers/ranking.controller';
import { DashboardService } from './services/dashboard.service';
import { EstadoResultadosService } from './services/estado-resultados.service';

/**
 * Análisis: estado de resultados por producto y línea (la foto de un mes cerrado o la vista
 * preliminar de uno abierto) y ranking (D14), y la evolución mensual del dashboard (D15). Solo lee.
 */
@Module({
  imports: [
    CierreModule,
    ContabilidadModule,
    PlataformaModule,
    SeguridadModule,
  ],
  controllers: [
    EstadoResultadosController,
    RankingController,
    DashboardController,
  ],
  providers: [EstadoResultadosService, DashboardService],
  exports: [EstadoResultadosService, DashboardService],
})
export class AnalisisModule {}
