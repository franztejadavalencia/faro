import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  GuardarProrrateoLineasDto,
  ProrrateoLineasDto,
} from '../dto/prorrateo-linea.dto';
import { ProrrateoLineaService } from '../services/prorrateo-linea.service';

/**
 * Porcentajes de gastos por línea (criterio `MANUAL_LINEA`, decisiones 143 y 175). Es
 * configuración del negocio, como el criterio (decisión 144): `negocio.ver` y `negocio.editar`.
 */
@ApiTags('negocio')
@ApiBearerAuth()
@Controller('negocio/prorrateo-lineas')
export class ProrrateoLineaController {
  constructor(private readonly servicio: ProrrateoLineaService) {}

  @Get()
  @RequierePermiso(MODULOS.NEGOCIO, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Porcentajes vigentes por línea, con su suma y si el juego está completo (suma 100)',
  })
  @ApiOkResponse({ type: ProrrateoLineasDto })
  obtener(): Promise<ProrrateoLineasDto> {
    return this.servicio.obtener();
  }

  @Put()
  @RequierePermiso(MODULOS.NEGOCIO, OPCIONES.EDITAR)
  @ApiOperation({
    summary:
      'Reemplaza el juego completo de porcentajes; rige en el próximo cierre',
  })
  @ApiOkResponse({ type: ProrrateoLineasDto })
  @ApiBadRequestResponse({
    description: 'No suman 100, repetidos o fuera de rango',
  })
  @ApiNotFoundResponse({ description: 'Una línea no existe o está inactiva' })
  guardar(@Body() dto: GuardarProrrateoLineasDto): Promise<ProrrateoLineasDto> {
    return this.servicio.guardar(dto);
  }
}
