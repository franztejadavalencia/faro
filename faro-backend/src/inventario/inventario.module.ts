import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { AjusteInventarioController } from './controllers/ajuste-inventario.controller';
import { InventarioController } from './controllers/inventario.controller';
import { AjusteInventarioDetalle } from './entities/ajuste-inventario-detalle.entity';
import { AjusteInventario } from './entities/ajuste-inventario.entity';
import { Existencia } from './entities/existencia.entity';
import { KardexMovimiento } from './entities/kardex-movimiento.entity';
import { Lote } from './entities/lote.entity';
import { AjusteInventarioService } from './services/ajuste-inventario.service';
import { InventarioConsultaService } from './services/inventario-consulta.service';
import { InventarioService } from './services/inventario.service';

/**
 * Inventario: el esquema (D5), `InventarioService` (D7), que mueve existencias, lotes y kardex
 * dentro de la transacción de los documentos, y los ajustes con el stock valorado y el kardex (D8).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Existencia,
      Lote,
      KardexMovimiento,
      AjusteInventario,
      AjusteInventarioDetalle,
    ]),
    PlataformaModule,
    ContabilidadModule,
    SeguridadModule,
  ],
  controllers: [AjusteInventarioController, InventarioController],
  providers: [
    InventarioService,
    AjusteInventarioService,
    InventarioConsultaService,
  ],
  exports: [TypeOrmModule, InventarioService],
})
export class InventarioModule {}
