import { Module } from '@nestjs/common';
import { CierreModule } from '@cierre/cierre.module';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { EstadoResultadosController } from './controllers/estado-resultados.controller';
import { RankingController } from './controllers/ranking.controller';
import { EstadoResultadosService } from './services/estado-resultados.service';

/**
 * Análisis (D14): estado de resultados por producto y línea (la foto de un mes cerrado o la vista
 * preliminar de uno abierto) y ranking. Solo lee. D15 (dashboard) reutiliza el servicio.
 */
@Module({
  imports: [
    CierreModule,
    ContabilidadModule,
    PlataformaModule,
    SeguridadModule,
  ],
  controllers: [EstadoResultadosController, RankingController],
  providers: [EstadoResultadosService],
  exports: [EstadoResultadosService],
})
export class AnalisisModule {}
