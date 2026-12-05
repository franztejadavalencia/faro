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
import { OmitirSinVerCostos } from '@seguridad/permiso/decorators/omitir-sin-ver-costos.decorator';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  ActualizarProductoDto,
  CrearProductoDto,
  FiltroProductosDto,
  ProductoDto,
} from '../dto/producto.dto';
import { ProductoService } from '../services/producto.service';

/**
 * Productos del catálogo del negocio de la sesión (spec §4.4). La búsqueda del POS es `GET ?q=`.
 * Toda respuesta trae el stock; el costo promedio y el valor, solo con `productos.ver_costos`
 * (decisiones 100 y 197).
 */
@ApiTags('productos')
@OmitirSinVerCostos(MODULOS.PRODUCTOS, ['costoPromedio', 'valor'])
@ApiBearerAuth()
@Controller('productos')
export class ProductoController {
  constructor(private readonly servicio: ProductoService) {}

  @Get()
  @RequierePermiso(MODULOS.PRODUCTOS, OPCIONES.VER)
  @ApiOperation({ summary: 'Lista paginada; por defecto solo los activos' })
  @ApiOkResponse({ description: 'Página de productos' })
  listar(@Query() filtro: FiltroProductosDto): Promise<PaginaDe<ProductoDto>> {
    return this.servicio.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.PRODUCTOS, OPCIONES.VER)
  @ApiOperation({ summary: 'Obtiene un producto' })
  @ApiOkResponse({ type: ProductoDto })
  @ApiNotFoundResponse()
  obtener(@Param('id', ParseIntPipe) id: number): Promise<ProductoDto> {
    return this.servicio.obtener(id);
  }

  @Post()
  @RequierePermiso(MODULOS.PRODUCTOS, OPCIONES.CREAR)
  @ApiOperation({ summary: 'Crea un producto' })
  @ApiCreatedResponse({ type: ProductoDto })
  @ApiConflictResponse()
  crear(@Body() dto: CrearProductoDto): Promise<ProductoDto> {
    return this.servicio.crear(dto);
  }

  @Patch(':id')
  @RequierePermiso(MODULOS.PRODUCTOS, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Cambia sus datos' })
  @ApiOkResponse({ type: ProductoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarProductoDto,
  ): Promise<ProductoDto> {
    return this.servicio.actualizar(id, dto);
  }

  @Delete(':id')
  @RequierePermiso(MODULOS.PRODUCTOS, OPCIONES.ELIMINAR)
  @ApiOperation({ summary: 'Desactiva (no borra la fila)' })
  @ApiOkResponse({ type: ProductoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  desactivar(@Param('id', ParseIntPipe) id: number): Promise<ProductoDto> {
    return this.servicio.desactivar(id);
  }

  @Post(':id/reactivar')
  @RequierePermiso(MODULOS.PRODUCTOS, OPCIONES.EDITAR)
  @ApiOperation({
    summary: 'Reactiva si su nombre, código o persona sigue libre',
  })
  @ApiOkResponse({ type: ProductoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  reactivar(@Param('id', ParseIntPipe) id: number): Promise<ProductoDto> {
    return this.servicio.reactivar(id);
  }
}
