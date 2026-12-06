import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseInterceptors,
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
import { EnvioRepetidoInterceptor } from '@common/interceptors/envio-repetido.interceptor';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  CopiarRecurrentesDto,
  CrearGastoDto,
  FiltroGastosDto,
  FiltroRecurrentesDto,
  GastoDto,
  GastoRecurrenteDto,
  PaginaGastosDto,
  ResultadoCopiaDto,
} from '../dto/gasto.dto';
import { GastoService } from '../services/gasto.service';

/**
 * Gastos indirectos del negocio de la sesión (spec §4.7, D11). Sin `@OmitirSinVerCostos`: el módulo
 * no tiene `ver_costos` y un gasto no es costo de mercadería, margen ni valor de inventario
 * (decisión 49); quien no debe verlos no tiene `gastos.ver`.
 */
@ApiTags('gastos')
@ApiBearerAuth()
@Controller('gastos')
export class GastoController {
  constructor(private readonly servicio: GastoService) {}

  @Get()
  @RequierePermiso(MODULOS.GASTOS, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Lista paginada (por defecto el mes en curso, sin anulados) con el resumen del filtro',
  })
  @ApiOkResponse({ type: PaginaGastosDto })
  listar(@Query() filtro: FiltroGastosDto): Promise<PaginaGastosDto> {
    return this.servicio.listar(filtro);
  }

  // Antes de `:id`, para que «recurrentes» no se lea como un id.
  @Get('recurrentes')
  @RequierePermiso(MODULOS.GASTOS, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Los recurrentes del mes anterior al de la fecha (por defecto hoy), con su copia si ya se copiaron',
  })
  @ApiOkResponse({ type: [GastoRecurrenteDto] })
  recurrentes(
    @Query() filtro: FiltroRecurrentesDto,
  ): Promise<GastoRecurrenteDto[]> {
    return this.servicio.recurrentes(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.GASTOS, OPCIONES.VER)
  @ApiOperation({ summary: 'Un gasto' })
  @ApiOkResponse({ type: GastoDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<GastoDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.GASTOS, OPCIONES.CREAR)
  @UseInterceptors(EnvioRepetidoInterceptor)
  @ApiOperation({ summary: 'Registra un gasto con su asiento' })
  @ApiCreatedResponse({ type: GastoDto })
  @ApiOkResponse({
    type: GastoDto,
    description: 'Reenvío con la misma clave: el gasto ya guardado',
  })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  crear(@Body() dto: CrearGastoDto): Promise<GastoDto> {
    return this.servicio.registrar(dto);
  }

  @Post('copiar-recurrentes')
  @RequierePermiso(MODULOS.GASTOS, OPCIONES.CREAR)
  @ApiOperation({
    summary:
      'Copia los recurrentes elegidos del mes anterior con una fecha; lo ya copiado no se duplica',
  })
  @ApiCreatedResponse({ type: ResultadoCopiaDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  copiarRecurrentes(
    @Body() dto: CopiarRecurrentesDto,
  ): Promise<ResultadoCopiaDto> {
    return this.servicio.copiarRecurrentes(dto);
  }

  @Post(':id/anular')
  @RequierePermiso(MODULOS.GASTOS, OPCIONES.ANULAR)
  @ApiOperation({
    summary: 'Anula el gasto: asiento inverso con su misma fecha',
  })
  @ApiCreatedResponse({ type: GastoDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AnularDto,
  ): Promise<GastoDto> {
    return this.servicio.anular(id, dto.motivo);
  }
}
