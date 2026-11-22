import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import { ActualizarNegocioDto, NegocioDto } from '../dto/negocio.dto';
import { NegocioService } from '../services/negocio.service';

/** Datos del negocio de la sesión (spec §4.3). El negocio sale del token. */
@ApiTags('negocio')
@ApiBearerAuth()
@Controller('negocio')
export class NegocioController {
  constructor(private readonly negocios: NegocioService) {}

  @Get()
  @RequierePermiso(MODULOS.NEGOCIO, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Datos del negocio: valuación, prorrateo, inicio y régimen vigente',
  })
  @ApiOkResponse({ type: NegocioDto })
  obtener(): Promise<NegocioDto> {
    return this.negocios.obtener();
  }

  @Patch()
  @RequierePermiso(MODULOS.NEGOCIO, OPCIONES.EDITAR)
  @ApiOperation({
    summary:
      'Cambia nombre, NIT o criterio de prorrateo (la valuación y la fecha de inicio son fijas)',
  })
  @ApiOkResponse({ type: NegocioDto })
  @ApiBadRequestResponse({
    description: 'Dato no válido, o se envió `metodoValuacion` o `fechaInicio`',
  })
  actualizar(@Body() dto: ActualizarNegocioDto): Promise<NegocioDto> {
    return this.negocios.actualizar(dto);
  }
}
