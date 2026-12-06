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
import { PaginaDe } from '@common/dto/paginacion.dto';
import { EnvioRepetidoInterceptor } from '@common/interceptors/envio-repetido.interceptor';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { OmitirSinVerCostos } from '@seguridad/permiso/decorators/omitir-sin-ver-costos.decorator';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  CompraDto,
  CompraResumenDto,
  CrearCompraDto,
  FiltroComprasDto,
} from '../dto/compra.dto';
import { CompraService } from '../services/compra.service';

/**
 * Compras del negocio de la sesión (spec §4.5, D9). Sin `compras.ver_costos` se omiten **todos los
 * montos** (decisión 205): quedan proveedor, fecha, factura, medio de pago, productos y cantidades.
 */
@ApiTags('compras')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.COMPRAS, [
  'precioUnitario',
  'bruto',
  'descuento',
  'iva',
  'neto',
  'costoUnitario',
  'totalBruto',
  'totalDescuento',
  'totalIva',
  'totalNeto',
])
@Controller('compras')
export class CompraController {
  constructor(private readonly servicio: CompraService) {}

  @Get()
  @RequierePermiso(MODULOS.COMPRAS, OPCIONES.VER)
  @ApiOperation({
    summary: 'Lista paginada; por defecto el mes en curso y sin anuladas',
  })
  @ApiOkResponse({ description: 'Página de compras' })
  listar(
    @Query() filtro: FiltroComprasDto,
  ): Promise<PaginaDe<CompraResumenDto>> {
    return this.servicio.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.COMPRAS, OPCIONES.VER)
  @ApiOperation({ summary: 'Una compra con sus líneas' })
  @ApiOkResponse({ type: CompraDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<CompraDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.COMPRAS, OPCIONES.CREAR)
  @UseInterceptors(EnvioRepetidoInterceptor)
  @ApiOperation({
    summary: 'Registra una compra: cada línea con cantidad e importe pagado',
  })
  @ApiCreatedResponse({ type: CompraDto })
  @ApiOkResponse({
    type: CompraDto,
    description: 'Reenvío con la misma clave: la compra ya guardada',
  })
  @ApiBadRequestResponse()
  crear(@Body() dto: CrearCompraDto): Promise<CompraDto> {
    return this.servicio.registrar(dto);
  }

  @Post(':id/anular')
  @RequierePermiso(MODULOS.COMPRAS, OPCIONES.ANULAR)
  @ApiOperation({ summary: 'Anula la compra: kardex y asiento inversos' })
  @ApiCreatedResponse({ type: CompraDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  anular(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AnularDto,
  ): Promise<CompraDto> {
    return this.servicio.anular(id, dto.motivo);
  }
}
