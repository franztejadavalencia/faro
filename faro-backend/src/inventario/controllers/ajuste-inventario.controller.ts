import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AnularDto } from '@common/dto/anular.dto';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { OmitirSinVerCostos } from '@seguridad/permiso/decorators/omitir-sin-ver-costos.decorator';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  AjusteDto,
  AjusteResumenDto,
  CrearAjusteDto,
  FiltroAjustesDto,
} from '../dto/ajuste-inventario.dto';
import { AjusteInventarioService } from '../services/ajuste-inventario.service';

/**
 * Inventario inicial y ajustes del negocio de la sesión (spec §4.3 y §4.5, D8). Costos y valores
 * solo con `ajustes_inventario.ver_costos` (decisión 100).
 */
@ApiTags('ajustes-inventario')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.AJUSTES_INVENTARIO, [
  'costoUnitario',
  'valor',
  'totalValor',
])
@Controller('ajustes-inventario')
export class AjusteInventarioController {
  constructor(private readonly servicio: AjusteInventarioService) {}

  @Get()
  @RequierePermiso(MODULOS.AJUSTES_INVENTARIO, OPCIONES.VER)
  @ApiOperation({
    summary: 'Lista paginada; por defecto el mes en curso y sin anulados',
  })
  @ApiOkResponse({ description: 'Página de ajustes' })
  listar(
    @Query() filtro: FiltroAjustesDto,
  ): Promise<PaginaDe<AjusteResumenDto>> {
    return this.servicio.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.AJUSTES_INVENTARIO, OPCIONES.VER)
  @ApiOperation({ summary: 'Un ajuste con sus líneas' })
  @ApiOkResponse({ type: AjusteDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<AjusteDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.AJUSTES_INVENTARIO, OPCIONES.CREAR)
  @ApiOperation({
    summary:
      'Registra un ajuste (el INICIAL toma la fecha de inicio; el CONTEO recibe la cantidad contada)',
  })
  @ApiCreatedResponse({ type: AjusteDto })
  @ApiBadRequestResponse()
  crear(@Body() dto: CrearAjusteDto): Promise<AjusteDto> {
    return this.servicio.registrar(dto);
  }

  @Post(':id/anular')
  @RequierePermiso(MODULOS.AJUSTES_INVENTARIO, OPCIONES.ANULAR)
  @ApiOperation({ summary: 'Anula el ajuste: kardex y asiento inversos' })
  @ApiCreatedResponse({ type: AjusteDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AnularDto,
  ): Promise<AjusteDto> {
    return this.servicio.anular(id, dto.motivo);
  }
}
