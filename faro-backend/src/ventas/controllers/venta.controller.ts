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
import { OmitirSinVerCostos } from '@seguridad/permiso/decorators/omitir-sin-ver-costos.decorator';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  CrearVentaResumidaDto,
  FiltroVentasDto,
  PaginaVentasDto,
  VentaDto,
} from '../dto/venta.dto';
import { VentaService } from '../services/venta.service';

/**
 * Ventas del negocio de la sesión (spec §4.6, D10): el listado por día, mes y empleado, la venta
 * manual resumida y la anulación. Sin `ventas.ver_costos` se omiten `costo` y `totalCosto`; la
 * venta neta y los impuestos no son costos (decisión 49).
 */
@ApiTags('ventas')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.VENTAS, ['costo', 'totalCosto'])
@Controller('ventas')
export class VentaController {
  constructor(private readonly servicio: VentaService) {}

  @Get()
  @RequierePermiso(MODULOS.VENTAS, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Lista paginada (por defecto hoy, sin anuladas) con el resumen del filtro',
  })
  @ApiOkResponse({ type: PaginaVentasDto })
  listar(@Query() filtro: FiltroVentasDto): Promise<PaginaVentasDto> {
    return this.servicio.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.VENTAS, OPCIONES.VER)
  @ApiOperation({ summary: 'Una venta con sus líneas' })
  @ApiOkResponse({ type: VentaDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<VentaDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.VENTAS, OPCIONES.CREAR)
  @UseInterceptors(EnvioRepetidoInterceptor)
  @ApiOperation({
    summary:
      'Registra una venta resumida: fecha, vendedor y cantidad e importe por producto',
  })
  @ApiCreatedResponse({ type: VentaDto })
  @ApiOkResponse({
    type: VentaDto,
    description: 'Reenvío con la misma clave: la venta ya guardada',
  })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  crear(@Body() dto: CrearVentaResumidaDto): Promise<VentaDto> {
    return this.servicio.registrarResumida(dto);
  }

  @Post(':id/anular')
  @RequierePermiso(MODULOS.VENTAS, OPCIONES.ANULAR)
  @ApiOperation({
    summary:
      'Anula la venta: repone el stock (los lotes exactos) y revierte el asiento',
  })
  @ApiCreatedResponse({ type: VentaDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AnularDto,
  ): Promise<VentaDto> {
    return this.servicio.anular(id, dto.motivo);
  }
}
