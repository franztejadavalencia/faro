import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validarEntorno, VariablesEntorno } from './config/env.validation';
import { opcionesTypeOrm } from '@database/typeorm.config';
import { CommonModule } from './common/common.module';
import { SaludModule } from './salud/salud.module';
import { AnalisisModule } from '@analisis/analisis.module';
import { CatalogoModule } from '@catalogo/catalogo.module';
import { CierreModule } from '@cierre/cierre.module';
import { ComprasModule } from '@compras/compras.module';
import { InventarioModule } from '@inventario/inventario.module';
import { VentasModule } from '@ventas/ventas.module';
import { ContabilidadModule } from '@contabilidad/contabilidad.module';
import { GastosModule } from '@gastos/gastos.module';
import { AdminPlataformaModule } from '@plataforma/admin/admin-plataforma.module';
import { PlataformaModule } from '@plataforma/plataforma.module';
import { SeguridadModule } from '@seguridad/seguridad.module';
import { AuthModule } from '@seguridad/auth/auth.module';
import { UsuarioModule } from '@seguridad/usuario/usuario.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: `.env.${process.env.NODE_ENV ?? 'development'}`,
      validate: validarEntorno,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<VariablesEntorno, true>) => ({
        ...opcionesTypeOrm({
          DB_HOST: config.get('DB_HOST', { infer: true }),
          DB_PORT: config.get('DB_PORT', { infer: true }),
          DB_NAME: config.get('DB_NAME', { infer: true }),
          DB_USER: config.get('DB_USER', { infer: true }),
          DB_PASSWORD: config.get('DB_PASSWORD', { infer: true }),
        }),
        autoLoadEntities: true,
      }),
    }),
    CommonModule,
    SaludModule,
    PlataformaModule,
    CatalogoModule,
    InventarioModule,
    ComprasModule,
    VentasModule,
    ContabilidadModule,
    GastosModule,
    CierreModule,
    AnalisisModule,
    SeguridadModule,
    AuthModule,
    UsuarioModule,
    AdminPlataformaModule,
  ],
})
export class AppModule {}
