import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Publico } from '@common/decorators/publico.decorator';
import { RegistroDto, RegistroRespuestaDto } from '../dto/registro.dto';
import { RegistroService } from '../services/registro.service';

/**
 * Registro autoservicio (spec §4.1): el único endpoint que **crea datos sin sesión**. Con el
 * `ThrottlerGuard` solo aquí (no global, decisión 92) y sin decir si un correo ya tiene cuenta.
 * El correo es el login del dueño, que elige su propia clave.
 */
@ApiTags('registro')
@Controller('registro')
@UseGuards(ThrottlerGuard)
export class RegistroController {
  constructor(private readonly registro: RegistroService) {}

  @Post()
  @Publico()
  @ApiOperation({
    summary:
      'El dueño crea su cuenta y su negocio (negocio, sucursal, régimen, plan de cuentas, roles y primer periodo) en una transacción',
  })
  @ApiCreatedResponse({
    type: RegistroRespuestaDto,
    description: 'Sin sesión: el dueño entra por `POST /api/auth/login`',
  })
  @ApiBadRequestResponse({
    description: 'Dato no válido, clave débil o fecha de inicio fuera de rango',
  })
  @ApiConflictResponse({
    description:
      'No se pudo completar el registro con esos datos (mensaje genérico: no dice si el correo ya existe)',
  })
  @ApiTooManyRequestsResponse({
    description: 'Demasiados registros desde esta IP',
  })
  registrar(@Body() dto: RegistroDto): Promise<RegistroRespuestaDto> {
    return this.registro.registrar(
      {
        negocio: dto.negocio,
        dueno: {
          nombre: dto.dueno.nombre,
          paterno: dto.dueno.paterno,
          materno: dto.dueno.materno,
          usuario: dto.dueno.correo,
          correo: dto.dueno.correo,
          clave: dto.dueno.clave,
        },
      },
      { debeCambiarClave: false },
    );
  }
}
