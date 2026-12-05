import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  ActualizarNegocioDto,
  CambiarRegimenDto,
  NegocioDto,
  RegimenVigenteDto,
} from '../dto/negocio.dto';
import { NegocioService } from '../services/negocio.service';
import { RegimenService } from '../services/regimen.service';

/** Datos del negocio de la sesión (spec §4.3). El negocio sale del token. */
@ApiTags('negocio')
@ApiBearerAuth()
@Controller('negocio')
export class NegocioController {
  constructor(
    private readonly negocios: NegocioService,
    private readonly regimenes: RegimenService,
  ) {}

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

  @Get('regimenes')
  @RequierePermiso(MODULOS.NEGOCIO, OPCIONES.VER)
  @ApiOperation({
    summary: 'Historial de regímenes del negocio, el más reciente primero',
  })
  @ApiOkResponse({ type: [RegimenVigenteDto] })
  historialRegimenes(): Promise<RegimenVigenteDto[]> {
    return this.regimenes.historial();
  }

  @Post('regimen')
  @RequierePermiso(MODULOS.NEGOCIO, OPCIONES.EDITAR)
  @ApiOperation({
    summary:
      'Cambia el régimen tributario desde el día 1 de un mes abierto (no recalcula documentos ya emitidos)',
  })
  @ApiCreatedResponse({ type: RegimenVigenteDto })
  @ApiBadRequestResponse({
    description:
      'Fecha que no es día 1, futura, de un mes cerrado, o régimen igual al actual',
  })
  @ApiConflictResponse({ description: 'Ya hay documentos desde esa fecha' })
  cambiarRegimen(@Body() dto: CambiarRegimenDto): Promise<RegimenVigenteDto> {
    return this.regimenes.cambiar(dto);
  }
}
