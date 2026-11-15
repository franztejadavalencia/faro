import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '../permiso/constants/modulos';
import { OPCIONES } from '../permiso/constants/opciones';
import { RequierePermiso } from '../permiso/decorators/requiere-permiso.decorator';
import {
  FiltroBitacoraActividadDto,
  PaginaActividadDto,
} from '../dto/filtro-bitacora-actividad.dto';
import { BitacoraActividadService } from '../services/bitacora-actividad.service';

/**
 * Consulta de la bitácora de actividad **del negocio** (decisión 115): las
 * escrituras exitosas y los errores. Mismo permiso que la de eventos (B9,
 * pregunta 4). Se declara antes de `BitacoraController` en el módulo para que
 * `actividad` no lo tome otra ruta.
 */
@ApiTags('bitacora')
@ApiBearerAuth()
@Controller('bitacora/actividad')
export class BitacoraActividadController {
  constructor(private readonly actividad: BitacoraActividadService) {}

  @Get()
  @RequierePermiso(MODULOS.BITACORA, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Pedidos del negocio (escrituras y errores), del más reciente al más antiguo, con filtros y paginación',
  })
  @ApiOkResponse({ type: PaginaActividadDto })
  @ApiBadRequestResponse({
    description:
      'Filtro inválido, `desde` > `hasta` o `idSolicitud` mal formado',
  })
  consultar(
    @Query() filtro: FiltroBitacoraActividadDto,
  ): Promise<PaginaActividadDto> {
    return this.actividad.consultar(filtro);
  }
}
