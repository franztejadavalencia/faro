import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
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
import { EnvioRepetidoInterceptor } from '@common/interceptors/envio-repetido.interceptor';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import { ComprobanteDto, CrearVentaPosDto } from '../dto/venta.dto';
import { VentaService } from '../services/venta.service';

/**
 * El POS (spec §4.6, D10): la venta de hoy con el precio del catálogo (decisión 206) y su
 * comprobante interno, que no trae costos. Un reenvío con la misma `claveEnvio` responde 200 con la
 * venta guardada (decisión 119).
 */
@ApiTags('pos')
@ApiBearerAuth()
@Controller('pos/ventas')
export class PosController {
  constructor(private readonly servicio: VentaService) {}

  @Post()
  @RequierePermiso(MODULOS.POS, OPCIONES.CREAR)
  @UseInterceptors(EnvioRepetidoInterceptor)
  @ApiOperation({
    summary: 'Registra la venta del POS y responde su comprobante',
  })
  @ApiCreatedResponse({ type: ComprobanteDto })
  @ApiOkResponse({
    type: ComprobanteDto,
    description: 'Reenvío con la misma clave: la venta ya guardada',
  })
  @ApiBadRequestResponse()
  crear(@Body() dto: CrearVentaPosDto): Promise<ComprobanteDto> {
    return this.servicio.registrarPos(dto);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.POS, OPCIONES.VER)
  @ApiOperation({ summary: 'El comprobante de una venta del POS (reimprimir)' })
  @ApiOkResponse({ type: ComprobanteDto })
  @ApiNotFoundResponse()
  comprobante(@Param('id', ParseIntPipe) id: number): Promise<ComprobanteDto> {
    return this.servicio.comprobante(id);
  }
}
