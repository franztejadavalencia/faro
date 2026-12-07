import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '@seguridad/auth/auth.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { UsuarioModule } from '@seguridad/usuario/usuario.module';
import { Negocio } from '../entities/negocio.entity';
import { AdminBitacoraController } from './controllers/admin-bitacora.controller';
import { AdminNegocioController } from './controllers/admin-negocio.controller';
import { AdminBitacoraService } from './services/admin-bitacora.service';
import { AdminNegocioService } from './services/admin-negocio.service';
import { ReautenticacionAdminService } from './services/reautenticacion-admin.service';

/**
 * Admin de plataforma (D16, spec §4.1 y §4.2): negocios, clave y 2FA del dueño y bitácora de
 * plataforma. Módulo **propio** y no `PlataformaModule` (que importan casi todos los de negocio).
 * No importa ningún módulo comercial (compras, ventas, inventario, contabilidad, cierre, análisis,
 * catálogo, gastos): el admin no ve datos comerciales (spec §2); un unit lo comprueba.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Negocio]),
    SeguridadModule,
    UsuarioModule,
    AuthModule,
  ],
  controllers: [AdminNegocioController, AdminBitacoraController],
  providers: [
    AdminNegocioService,
    AdminBitacoraService,
    ReautenticacionAdminService,
  ],
})
export class AdminPlataformaModule {}
