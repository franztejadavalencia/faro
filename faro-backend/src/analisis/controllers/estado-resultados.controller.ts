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
  EstadoResultadosDto,
  FiltroEstadoResultadosDto,
} from '../dto/analisis.dto';
import { EstadoResultadosService } from '../services/estado-resultados.service';

/** Estado de resultados por producto y línea del negocio de la sesión (spec §4.10, D14). */
@ApiTags('analisis')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.ESTADO_RESULTADOS, CAMPOS_DE_COSTO)
@Controller('analisis/estado-resultados')
export class EstadoResultadosController {
  constructor(private readonly servicio: EstadoResultadosService) {}

  @Get()
  @RequierePermiso(MODULOS.ESTADO_RESULTADOS, OPCIONES.VER)
  @ApiOperation({
    summary:
      'El estado de resultados del mes: la foto si está cerrado, la vista preliminar si no',
  })
  @ApiOkResponse({ type: EstadoResultadosDto })
  @ApiBadRequestResponse()
  consultar(
    @Query() filtro: FiltroEstadoResultadosDto,
  ): Promise<EstadoResultadosDto> {
    return this.servicio.consultar(filtro);
  }
}
