import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { InventarioModule } from '@inventario/inventario.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { CompraController } from './controllers/compra.controller';
import { CompraDetalle } from './entities/compra-detalle.entity';
import { Compra } from './entities/compra.entity';
import { CompraService } from './services/compra.service';

/** Compras: el esquema (D5) y el servicio con kardex y asiento (D9). */
@Module({
  imports: [
    TypeOrmModule.forFeature([Compra, CompraDetalle]),
    InventarioModule,
    ContabilidadModule,
    PlataformaModule,
    SeguridadModule,
  ],
  controllers: [CompraController],
  providers: [CompraService],
  exports: [TypeOrmModule],
})
export class ComprasModule {}
