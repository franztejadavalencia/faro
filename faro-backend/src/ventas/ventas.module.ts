import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { InventarioModule } from '@inventario/inventario.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { PosController } from './controllers/pos.controller';
import { VentaController } from './controllers/venta.controller';
import { VentaDetalle } from './entities/venta-detalle.entity';
import { Venta } from './entities/venta.entity';
import { VentaService } from './services/venta.service';

/** Ventas: el esquema (D5) y la venta del POS y resumida con kardex y asiento (D10). */
@Module({
  imports: [
    TypeOrmModule.forFeature([Venta, VentaDetalle]),
    InventarioModule,
    ContabilidadModule,
    PlataformaModule,
    SeguridadModule,
  ],
  controllers: [PosController, VentaController],
  providers: [VentaService],
  exports: [TypeOrmModule],
})
export class VentasModule {}
