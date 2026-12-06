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
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import { CuadreDto, FiltroCuadreDto } from '../dto/cuadre.dto';
import { CuadreService } from '../services/cuadre.service';

/** Control de cuadre del mes (spec §4.8 y §5.10, D12): el negocio sale del contexto. */
@ApiTags('contabilidad')
@ApiBearerAuth()
@Controller('contabilidad/cuadre')
export class CuadreController {
  constructor(private readonly servicio: CuadreService) {}

  @Get()
  @RequierePermiso(MODULOS.CUADRE, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Las tres igualdades de spec §5.10 y los valores del mes por producto',
  })
  @ApiOkResponse({ type: CuadreDto })
  @ApiBadRequestResponse()
  consultar(@Query() filtro: FiltroCuadreDto): Promise<CuadreDto> {
    return this.servicio.consultar(filtro);
  }
}
