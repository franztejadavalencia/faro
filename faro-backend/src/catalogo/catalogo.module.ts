import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsuarioModule } from '@seguridad/usuario/usuario.module';
import { LineaController } from './controllers/linea.controller';
import { ProductoController } from './controllers/producto.controller';
import { ProrrateoLineaController } from './controllers/prorrateo-linea.controller';
import { ProveedorController } from './controllers/proveedor.controller';
import { Linea } from './entities/linea.entity';
import { Producto } from './entities/producto.entity';
import { ProrrateoLinea } from './entities/prorrateo-linea.entity';
import { Proveedor } from './entities/proveedor.entity';
import { LineaService } from './services/linea.service';
import { ProductoService } from './services/producto.service';
import { ProrrateoLineaService } from './services/prorrateo-linea.service';
import { ProveedorService } from './services/proveedor.service';

/** Catálogo (D4): líneas, productos, proveedores y el prorrateo por línea. */
@Module({
  imports: [
    TypeOrmModule.forFeature([Linea, Producto, Proveedor, ProrrateoLinea]),
    UsuarioModule,
  ],
  controllers: [
    LineaController,
    ProductoController,
    ProveedorController,
    ProrrateoLineaController,
  ],
  providers: [
    LineaService,
    ProductoService,
    ProveedorService,
    ProrrateoLineaService,
  ],
  exports: [TypeOrmModule, LineaService, ProductoService, ProveedorService],
})
export class CatalogoModule {}
