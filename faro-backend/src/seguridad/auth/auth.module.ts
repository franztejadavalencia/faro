import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { VariablesEntorno } from '../../config/env.validation';
import { PermisoGuard } from '../permiso/guards/permiso.guard';
import { PermisoModule } from '../permiso/permiso.module';
import { SeguridadModule } from '../seguridad.module';
import { ALGORITMO_TOKEN, VIGENCIA_TOKEN } from './constants/auth.constants';
import { Cuenta2faController } from './controllers/cuenta-2fa.controller';
import { AuthController } from './controllers/auth.controller';
import { DosFactoresController } from './controllers/dos-factores.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AuthService } from './services/auth.service';
import { CifradoTotpService } from './services/cifrado-totp.service';
import { Cuenta2faService } from './services/cuenta-2fa.service';
import { SegundoFactorService } from './services/segundo-factor.service';
import { DosFactoresService } from './services/dos-factores.service';
import { IntentosService } from './services/intentos.service';
import { TokenService } from './services/token.service';

@Module({
  imports: [
    SeguridadModule,
    PermisoModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<VariablesEntorno, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { expiresIn: VIGENCIA_TOKEN, algorithm: ALGORITMO_TOKEN },
        verifyOptions: { algorithms: [ALGORITMO_TOKEN] },
      }),
    }),
  ],
  controllers: [AuthController, DosFactoresController, Cuenta2faController],
  providers: [
    AuthService,
    TokenService,
    IntentosService,
    CifradoTotpService,
    DosFactoresService,
    SegundoFactorService,
    Cuenta2faService,
    // Guards globales, en este orden: primero la sesión, luego el permiso.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermisoGuard },
  ],
  // `SegundoFactorService` e `IntentosService`: la reautenticación con TOTP del admin de plataforma (D16).
  exports: [TokenService, SegundoFactorService, IntentosService],
})
export class AuthModule {}
