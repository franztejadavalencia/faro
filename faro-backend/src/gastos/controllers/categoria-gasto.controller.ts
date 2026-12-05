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
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import {
  ActualizarCategoriaGastoDto,
  CategoriaGastoDto,
  CrearCategoriaGastoDto,
  FiltroCategoriasGastoDto,
} from '../dto/categoria-gasto.dto';
import { CategoriaGastoService } from '../services/categoria-gasto.service';

/** Categorías de gasto indirecto del negocio de la sesión (spec §4.3, decisión 40). */
@ApiTags('categorias-gasto')
@ApiBearerAuth()
@Controller('categorias-gasto')
export class CategoriaGastoController {
  constructor(private readonly categorias: CategoriaGastoService) {}

  @Get()
  @RequierePermiso(MODULOS.CATEGORIAS_GASTO, OPCIONES.VER)
  @ApiOperation({ summary: 'Lista las categorías con su subcuenta 5.2.1.NN' })
  @ApiOkResponse({ type: [CategoriaGastoDto] })
  listar(
    @Query() filtro: FiltroCategoriasGastoDto,
  ): Promise<CategoriaGastoDto[]> {
    return this.categorias.listar(filtro);
  }

  @Post()
  @RequierePermiso(MODULOS.CATEGORIAS_GASTO, OPCIONES.CREAR)
  @ApiOperation({
    summary:
      'Crea una categoría y, en la misma transacción, su subcuenta 5.2.1.NN',
  })
  @ApiCreatedResponse({ type: CategoriaGastoDto })
  @ApiConflictResponse({
    description: 'El nombre ya existe o se llegó al máximo de 99 categorías',
  })
  crear(@Body() dto: CrearCategoriaGastoDto): Promise<CategoriaGastoDto> {
    return this.categorias.crear(dto);
  }

  @Patch(':id')
  @RequierePermiso(MODULOS.CATEGORIAS_GASTO, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Renombra la categoría y su subcuenta' })
  @ApiOkResponse({ type: CategoriaGastoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'El nombre ya existe' })
  renombrar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarCategoriaGastoDto,
  ): Promise<CategoriaGastoDto> {
    return this.categorias.renombrar(id, dto.nombre);
  }

  @Delete(':id')
  @RequierePermiso(MODULOS.CATEGORIAS_GASTO, OPCIONES.ELIMINAR)
  @ApiOperation({
    summary: 'Desactiva la categoría; su cuenta y sus asientos no se tocan',
  })
  @ApiOkResponse({ type: CategoriaGastoDto })
  @ApiNotFoundResponse()
  desactivar(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CategoriaGastoDto> {
    return this.categorias.desactivar(id);
  }

  @Post(':id/reactivar')
  @RequierePermiso(MODULOS.CATEGORIAS_GASTO, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Reactiva una categoría desactivada' })
  @ApiOkResponse({ type: CategoriaGastoDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Ya hay una activa con ese nombre' })
  reactivar(@Param('id', ParseIntPipe) id: number): Promise<CategoriaGastoDto> {
    return this.categorias.reactivar(id);
  }
}
