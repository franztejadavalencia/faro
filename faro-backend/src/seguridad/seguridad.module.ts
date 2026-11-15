import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BitacoraActividad } from '@common/actividad/bitacora-actividad.entity';
import { BitacoraActividadController } from './controllers/bitacora-actividad.controller';
import { BitacoraController } from './controllers/bitacora.controller';
import { Bitacora } from './entities/bitacora.entity';
import { Persona } from './entities/persona.entity';
import { UsuarioCodigoRespaldo } from './entities/usuario-codigo-respaldo.entity';
import { Usuario } from './entities/usuario.entity';
import { BitacoraActividadService } from './services/bitacora-actividad.service';
import { BitacoraService } from './services/bitacora.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Persona,
      Usuario,
      UsuarioCodigoRespaldo,
      Bitacora,
      BitacoraActividad,
    ]),
  ],
  controllers: [BitacoraActividadController, BitacoraController],
  providers: [BitacoraService, BitacoraActividadService],
  exports: [TypeOrmModule, BitacoraService],
})
export class SeguridadModule {}
