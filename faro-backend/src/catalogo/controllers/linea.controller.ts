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
import {
  ActualizarLineaDto,
  CrearLineaDto,
  FiltroLineasDto,
  LineaDto,
} from '../dto/linea.dto';
import { LineaService } from '../services/linea.service';

/** Líneas de productos del negocio de la sesión (spec §4.4). */
@ApiTags('lineas')
@ApiBearerAuth()
@Controller('lineas')
export class LineaController {
  constructor(private readonly servicio: LineaService) {}

  @Get()
  @RequierePermiso(MODULOS.LINEAS, OPCIONES.VER)
  @ApiOperation({ summary: 'Lista paginada; por defecto solo los activos' })
  @ApiOkResponse({ description: 'Página de líneas' })
  listar(@Query() filtro: FiltroLineasDto): Promise<PaginaDe<LineaDto>> {
    return this.servicio.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.LINEAS, OPCIONES.VER)
  @ApiOperation({ summary: 'Obtiene una línea' })
  @ApiOkResponse({ type: LineaDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<LineaDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.LINEAS, OPCIONES.CREAR)
  @ApiOperation({ summary: 'Crea una línea' })
  @ApiCreatedResponse({ type: LineaDto })
  @ApiConflictResponse()
  crear(@Body() dto: CrearLineaDto): Promise<LineaDto> {
    return this.servicio.crear(dto);
  }

  @Patch(':id')
  @RequierePermiso(MODULOS.LINEAS, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Cambia sus datos' })
  @ApiOkResponse({ type: LineaDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarLineaDto,
  ): Promise<LineaDto> {
    return this.servicio.renombrar(id, dto.nombre);
  }

  @Delete(':id')
  @RequierePermiso(MODULOS.LINEAS, OPCIONES.ELIMINAR)
  @ApiOperation({ summary: 'Desactiva (no borra la fila)' })
  @ApiOkResponse({ type: LineaDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  desactivar(@Param('id', ParseIntPipe) id: number): Promise<LineaDto> {
    return this.servicio.desactivar(id);
  }

  @Post(':id/reactivar')
  @RequierePermiso(MODULOS.LINEAS, OPCIONES.EDITAR)
  @ApiOperation({
    summary: 'Reactiva si su nombre, código o persona sigue libre',
  })
  @ApiOkResponse({ type: LineaDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  reactivar(@Param('id', ParseIntPipe) id: number): Promise<LineaDto> {
    return this.servicio.reactivar(id);
  }
}
