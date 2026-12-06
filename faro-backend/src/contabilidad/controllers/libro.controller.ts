import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  DiarioDto,
  FiltroDiarioDto,
  FiltroMayorDto,
  MayorDto,
} from '../dto/libro.dto';
import { LibroService } from '../services/libro.service';

/** Libro diario del mes y libro mayor por cuenta, con su auxiliar por producto (spec §4.8, D12). */
@ApiTags('contabilidad')
@ApiBearerAuth()
@Controller('contabilidad')
export class LibroController {
  constructor(private readonly servicio: LibroService) {}

  @Get('diario')
  @RequierePermiso(MODULOS.LIBRO_DIARIO, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Libro diario del mes, en orden (fecha, número), paginado por asiento',
  })
  @ApiOkResponse({ type: DiarioDto })
  @ApiBadRequestResponse()
  diario(@Query() filtro: FiltroDiarioDto): Promise<DiarioDto> {
    return this.servicio.diario(filtro);
  }

  @Get('mayor')
  @RequierePermiso(MODULOS.LIBRO_MAYOR, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Libro mayor de una cuenta (o el auxiliar de un producto) con saldo anterior y acumulado',
  })
  @ApiOkResponse({ type: MayorDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  mayor(@Query() filtro: FiltroMayorDto): Promise<MayorDto> {
    return this.servicio.mayor(filtro);
  }
}
