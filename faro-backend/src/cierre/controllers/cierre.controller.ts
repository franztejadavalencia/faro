import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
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
import {
  CerrarMesDto,
  CierreDto,
  MesDelCierreDto,
  ReabrirMesDto,
} from '../dto/cierre.dto';
import { CierreService } from '../services/cierre.service';

/**
 * Cierre y reapertura de mes del negocio de la sesión (spec §4.9, D13). El mes va explícito
 * (decisión 218); el negocio sale del contexto.
 */
@ApiTags('cierre')
@ApiBearerAuth()
@Controller('cierre')
export class CierreController {
  constructor(private readonly servicio: CierreService) {}

  @Get()
  @RequierePermiso(MODULOS.CIERRE_MENSUAL, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Los meses desde fecha_inicio con su estado, el siguiente a cerrar y el reabrible',
  })
  @ApiOkResponse({ type: [MesDelCierreDto] })
  listar(): Promise<MesDelCierreDto[]> {
    return this.servicio.listar();
  }

  @Post('cerrar')
  @HttpCode(200)
  @RequierePermiso(MODULOS.CIERRE_MENSUAL, OPCIONES.CERRAR)
  @ApiOperation({
    summary:
      'Cierra el mes (el siguiente, ya terminado): exige el cuadre y guarda la foto',
  })
  @ApiOkResponse({ type: CierreDto })
  @ApiBadRequestResponse()
  cerrar(@Body() dto: CerrarMesDto): Promise<CierreDto> {
    return this.servicio.cerrar(dto);
  }

  @Post('reabrir')
  @HttpCode(200)
  @RequierePermiso(MODULOS.CIERRE_MENSUAL, OPCIONES.REABRIR)
  @ApiOperation({
    summary: 'Reabre el último mes cerrado, con motivo; borra su foto',
  })
  @ApiOkResponse({ type: CierreDto })
  @ApiBadRequestResponse()
  reabrir(@Body() dto: ReabrirMesDto): Promise<CierreDto> {
    return this.servicio.reabrir(dto);
  }
}
