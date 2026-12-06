import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { OmitirSinVerCostos } from '@seguridad/permiso/decorators/omitir-sin-ver-costos.decorator';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  FiltroKardexDto,
  FiltroStockDto,
  KardexDto,
  StockValoradoDto,
} from '../dto/inventario.dto';
import { InventarioConsultaService } from '../services/inventario-consulta.service';

/**
 * Stock valorado y kardex por producto (spec §4.5, D8). Costos y valores solo con
 * `inventario.ver_costos` (decisión 100): sin él quedan las cantidades.
 */
@ApiTags('inventario')
@ApiBearerAuth()
@OmitirSinVerCostos(MODULOS.INVENTARIO, [
  'costoPromedio',
  'costoUnitario',
  'valor',
  'saldoValor',
  'totalValor',
])
@Controller('inventario')
export class InventarioController {
  constructor(private readonly servicio: InventarioConsultaService) {}

  @Get('stock')
  @RequierePermiso(MODULOS.INVENTARIO, OPCIONES.VER)
  @ApiOperation({ summary: 'Stock valorado con aviso de stock bajo el mínimo' })
  @ApiOkResponse({ type: StockValoradoDto })
  stock(@Query() filtro: FiltroStockDto): Promise<StockValoradoDto> {
    return this.servicio.stock(filtro);
  }

  @Get('kardex/:idProducto')
  @RequierePermiso(MODULOS.INVENTARIO, OPCIONES.VER)
  @ApiOperation({
    summary: 'Kardex de un producto: saldo anterior y movimientos del rango',
  })
  @ApiOkResponse({ type: KardexDto })
  @ApiNotFoundResponse()
  kardex(
    @Param('idProducto', ParseIntPipe) idProducto: number,
    @Query() filtro: FiltroKardexDto,
  ): Promise<KardexDto> {
    return this.servicio.kardex(idProducto, filtro);
  }
}
