import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import { ActorGestion } from '@seguridad/usuario/types/actor-gestion';
import { ActorPlataforma } from '../decorators/actor-plataforma.decorator';
import {
  ClaveTemporalDto,
  DuenoDto,
  FiltroNegociosDto,
  MotivoObligatorioDto,
  MotivoOpcionalDto,
  NegocioAdminDto,
  PaginaNegociosDto,
  Restablecer2faDuenoDto,
  RestablecerClaveDuenoDto,
} from '../dto/admin.dto';
import { AdminNegocioService } from '../services/admin-negocio.service';

const NO_EXISTE = 'El negocio no existe (o no tiene dueño activo)';
const CODIGO_2FA =
  'El código 2FA del admin no es correcto (suma al bloqueo del admin)';

/**
 * Admin de plataforma sobre los negocios (D16). Solo datos de **cuenta**: nada comercial
 * (spec §2). Quien actúa sale de la sesión (`@ActorPlataforma`); el negocio, de la ruta, y el
 * dueño se busca en el servidor.
 */
@ApiTags('plataforma')
@ApiBearerAuth()
@Controller('plataforma/negocios')
export class AdminNegocioController {
  constructor(private readonly admin: AdminNegocioService) {}

  @Get()
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.VER)
  @ApiOperation({
    summary: 'Negocios con su estado y su dueño (datos de cuenta, paginados)',
  })
  @ApiOkResponse({ type: PaginaNegociosDto })
  listar(@Query() filtro: FiltroNegociosDto): Promise<PaginaNegociosDto> {
    return this.admin.listar(filtro);
  }

  @Get(':id')
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.VER)
  @ApiOperation({ summary: 'Un negocio (datos de cuenta)' })
  @ApiOkResponse({ type: NegocioAdminDto })
  @ApiNotFoundResponse({ description: 'No existe' })
  obtener(@Param('id', ParseIntPipe) id: number): Promise<NegocioAdminDto> {
    return this.admin.obtener(id);
  }

  @Post(':id/suspender')
  @HttpCode(HttpStatus.OK)
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.EDITAR)
  @ApiOperation({
    summary:
      'Suspende el negocio: nadie entra y las sesiones abiertas dan 401 (motivo obligatorio)',
  })
  @ApiOkResponse({ type: NegocioAdminDto })
  @ApiNotFoundResponse({ description: 'No existe' })
  @ApiConflictResponse({ description: 'Ya está suspendido' })
  suspender(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoObligatorioDto,
    @ActorPlataforma() actor: ActorGestion,
  ): Promise<NegocioAdminDto> {
    return this.admin.suspender(id, dto, actor);
  }

  @Post(':id/activar')
  @HttpCode(HttpStatus.OK)
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Reactiva un negocio suspendido' })
  @ApiOkResponse({ type: NegocioAdminDto })
  @ApiNotFoundResponse({ description: 'No existe' })
  @ApiConflictResponse({ description: 'Ya está activo' })
  activar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoOpcionalDto,
    @ActorPlataforma() actor: ActorGestion,
  ): Promise<NegocioAdminDto> {
    return this.admin.activar(id, dto, actor);
  }

  @Post(':id/dueno/restablecer-clave')
  @HttpCode(HttpStatus.OK)
  // La clave temporal viaja en la respuesta: ningún caché la guarda (pregunta 2).
  @Header('Cache-Control', 'no-store')
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.EDITAR)
  @ApiOperation({
    summary:
      'Clave temporal nueva del dueño, generada por el sistema y entregada una sola vez; debe cambiarla al entrar',
  })
  @ApiOkResponse({ type: ClaveTemporalDto })
  @ApiBadRequestResponse({ description: CODIGO_2FA })
  @ApiNotFoundResponse({ description: NO_EXISTE })
  restablecerClave(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RestablecerClaveDuenoDto,
    @ActorPlataforma() actor: ActorGestion,
  ): Promise<ClaveTemporalDto> {
    return this.admin.restablecerClave(id, dto, actor);
  }

  @Post(':id/dueno/desbloquear')
  @HttpCode(HttpStatus.OK)
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.EDITAR)
  @ApiOperation({ summary: 'Levanta el bloqueo temporal del dueño' })
  @ApiOkResponse({ type: DuenoDto })
  @ApiNotFoundResponse({ description: NO_EXISTE })
  desbloquear(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoOpcionalDto,
    @ActorPlataforma() actor: ActorGestion,
  ): Promise<DuenoDto> {
    return this.admin.desbloquear(id, dto, actor);
  }

  @Post(':id/dueno/restablecer-2fa')
  @HttpCode(HttpStatus.OK)
  @RequierePermiso(MODULOS.NEGOCIOS, OPCIONES.EDITAR)
  @ApiOperation({
    summary:
      'Apaga la 2FA del dueño (sin secreto ni códigos; sus sesiones abiertas dan 401). Motivo obligatorio',
  })
  @ApiOkResponse({ type: DuenoDto })
  @ApiBadRequestResponse({ description: CODIGO_2FA })
  @ApiNotFoundResponse({ description: NO_EXISTE })
  @ApiConflictResponse({ description: 'El dueño no tiene la 2FA activa' })
  restablecer2fa(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: Restablecer2faDuenoDto,
    @ActorPlataforma() actor: ActorGestion,
  ): Promise<DuenoDto> {
    return this.admin.restablecer2fa(id, dto, actor);
  }
}
