import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { MODULOS } from '@seguridad/permiso/constants/modulos';
import { OPCIONES } from '@seguridad/permiso/constants/opciones';
import { RequierePermiso } from '@seguridad/permiso/decorators/requiere-permiso.decorator';
import { CuentaDelPlanDto } from '../dto/libro.dto';
import { LibroService } from '../services/libro.service';

/** Plan de cuentas del negocio, de solo lectura (spec §4.8, D12). */
@ApiTags('contabilidad')
@ApiBearerAuth()
@Controller('contabilidad/plan-cuentas')
export class PlanCuentasController {
  constructor(private readonly servicio: LibroService) {}

  @Get()
  @RequierePermiso(MODULOS.PLAN_CUENTAS, OPCIONES.VER)
  @ApiOperation({ summary: 'Las cuentas del negocio en orden de código' })
  @ApiOkResponse({ type: [CuentaDelPlanDto] })
  listar(): Promise<CuentaDelPlanDto[]> {
    return this.servicio.planCuentas();
  }
}
