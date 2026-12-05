import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import { BuscarPersonaDto } from '@seguridad/persona/dto/persona.dto';
import {
  ActualizarProveedorDto,
  CrearProveedorDto,
  FiltroProveedoresDto,
  PersonaParaProveedorDto,
  ProveedorDto,
} from '../dto/proveedor.dto';
import { ProveedorService } from '../services/proveedor.service';

/** Proveedores del negocio de la sesión (spec §4.4, decisión 43). */
@ApiTags('proveedores')
@ApiBearerAuth()
@Controller('proveedores')
export class ProveedorController {
  constructor(private readonly servicio: ProveedorService) {}

  /** Antes de `:id`: la ruta literal no debe leerse como un id. */
  @Get('personas')
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.CREAR)
  @ApiOperation({
    summary:
      'Busca personas del negocio por documento o nombre (máx. 20) para el alta de un proveedor',
  })
  @ApiOkResponse({ type: [PersonaParaProveedorDto] })
  buscarPersonas(
    @Query() filtro: BuscarPersonaDto,
  ): Promise<PersonaParaProveedorDto[]> {
    return this.servicio.buscarPersonas(filtro.q);
  }

  @Get()
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.VER)
  @ApiOperation({ summary: 'Lista paginada; por defecto solo los activos' })
  @ApiOkResponse({ description: 'Página de proveedores' })
  listar(
    @Query() filtro: FiltroProveedoresDto,
  ): Promise<PaginaDe<ProveedorDto>> {
    return this.servicio.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.VER)
  @ApiOperation({ summary: 'Obtiene un proveedor' })
  @ApiOkResponse({ type: ProveedorDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<ProveedorDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.CREAR)
  @ApiOperation({ summary: 'Crea un proveedor' })
  @ApiCreatedResponse({ type: ProveedorDto })
  @ApiConflictResponse()
  crear(@Body() dto: CrearProveedorDto): Promise<ProveedorDto> {
    return this.servicio.crear(dto);
  }

  @Patch(':id')
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Cambia sus datos' })
  @ApiOkResponse({ type: ProveedorDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarProveedorDto,
  ): Promise<ProveedorDto> {
    return this.servicio.actualizar(id, dto);
  }

  @Delete(':id')
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.ELIMINAR)
  @ApiOperation({ summary: 'Desactiva (no borra la fila)' })
  @ApiOkResponse({ type: ProveedorDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  desactivar(@Param('id', ParseIntPipe) id: number): Promise<ProveedorDto> {
    return this.servicio.desactivar(id);
  }

  @Post(':id/reactivar')
  @RequierePermiso(MODULOS.PROVEEDORES, OPCIONES.EDITAR)
  @ApiOperation({
    summary: 'Reactiva si su nombre, código o persona sigue libre',
  })
  @ApiOkResponse({ type: ProveedorDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  reactivar(@Param('id', ParseIntPipe) id: number): Promise<ProveedorDto> {
    return this.servicio.reactivar(id);
  }
}
