import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { OmitirSinVerCostos } from '@seguridad/permiso/decorators/omitir-sin-ver-costos.decorator';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  CAMPOS_DE_COSTO,
  DashboardDto,
  FiltroDashboardDto,
} from '../dto/analisis.dto';
import { DashboardService } from '../services/dashboard.service';

/**
 * Evolución mensual de ventas, MC y utilidad del negocio de la sesión (spec §4.10, D15). Las claves
 * de las series y de las variaciones se llaman como las de `CAMPOS_DE_COSTO`, así que la misma lista
 * las omite sin `ver_costos`, también en la variación de MC y de resultado.
 */
@ApiTags('analisis')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.DASHBOARD, CAMPOS_DE_COSTO)
@Controller('analisis/dashboard')
export class DashboardController {
  constructor(private readonly servicio: DashboardService) {}

  @Get()
  @RequierePermiso(MODULOS.DASHBOARD, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Los últimos meses con sus totales, la variación contra el mes anterior y el cambio de régimen',
  })
  @ApiOkResponse({ type: DashboardDto })
  @ApiBadRequestResponse()
  consultar(@Query() filtro: FiltroDashboardDto): Promise<DashboardDto> {
    return this.servicio.consultar(filtro);
  }
}
