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
  FiltroRankingDto,
  RankingDto,
} from '../dto/analisis.dto';
import { EstadoResultadosService } from '../services/estado-resultados.service';

/** Los productos y líneas que más ganan y que más pierden del mes (spec §4.10, D14). */
@ApiTags('analisis')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.RANKING, CAMPOS_DE_COSTO)
@Controller('analisis/ranking')
export class RankingController {
  constructor(private readonly servicio: EstadoResultadosService) {}

  @Get()
  @RequierePermiso(MODULOS.RANKING, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Los que más ganan (UN > 0) y los que más pierden (UN < 0) del mes',
  })
  @ApiOkResponse({ type: RankingDto })
  @ApiBadRequestResponse()
  consultar(@Query() filtro: FiltroRankingDto): Promise<RankingDto> {
    return this.servicio.ranking(filtro);
  }
}
