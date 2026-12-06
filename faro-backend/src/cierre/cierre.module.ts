import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { CierreController } from './controllers/cierre.controller';
import { ResultadoMensualProducto } from './entities/resultado-mensual-producto.entity';
import { ResultadoMensual } from './entities/resultado-mensual.entity';
import { CierreService } from './services/cierre.service';
import { ResultadoMensualService } from './services/resultado-mensual.service';

/**
 * Cierre y reapertura de mes con la foto del estado de resultados (D13). `ResultadoMensualService`
 * calcula el resultado sin escribir; lo usa también la vista preliminar de D14.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ResultadoMensual, ResultadoMensualProducto]),
    ContabilidadModule,
    PlataformaModule,
    SeguridadModule,
  ],
  controllers: [CierreController],
  providers: [CierreService, ResultadoMensualService],
  exports: [TypeOrmModule, ResultadoMensualService],
})
export class CierreModule {}
