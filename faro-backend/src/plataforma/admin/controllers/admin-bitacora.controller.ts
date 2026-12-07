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
import {
  FiltroBitacoraPlataformaDto,
  PaginaBitacoraPlataformaDto,
} from '../dto/admin.dto';
import { AdminBitacoraService } from '../services/admin-bitacora.service';

@ApiTags('plataforma')
@ApiBearerAuth()
@Controller('plataforma/bitacora')
export class AdminBitacoraController {
  constructor(private readonly bitacora: AdminBitacoraService) {}

  @Get()
  @RequierePermiso(MODULOS.BITACORA_PLATAFORMA, OPCIONES.VER)
  @ApiOperation({
    summary:
      'Bitácora de plataforma: lo que pasa sin negocio y las acciones del admin sobre un negocio; nunca datos comerciales',
  })
  @ApiOkResponse({ type: PaginaBitacoraPlataformaDto })
  @ApiBadRequestResponse({ description: 'Filtro inválido o `desde` > `hasta`' })
  consultar(
    @Query() filtro: FiltroBitacoraPlataformaDto,
  ): Promise<PaginaBitacoraPlataformaDto> {
    return this.bitacora.consultar(filtro);
  }
}
