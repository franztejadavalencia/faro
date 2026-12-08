import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Publico } from '@common/decorators/publico.decorator';
import { RegimenTributarioDto } from '../dto/negocio.dto';
import { aRegimenDto } from '../services/negocio.service';
import { RegimenService } from '../services/regimen.service';

/**
 * Catálogo global de regímenes (spec §5.1): no es dato de ningún negocio ni es sensible, y es **público**
 * porque el formulario de registro lo lee antes de tener sesión (V1a, decisión 260). Las tasas siguen
 * siendo parámetros del sistema.
 */
@ApiTags('negocio')
@Controller('regimenes-tributarios')
export class RegimenTributarioController {
  constructor(private readonly regimenes: RegimenService) {}

  @Get()
  @Publico()
  @ApiOperation({ summary: 'Regímenes tributarios con sus tasas' })
  @ApiOkResponse({ type: [RegimenTributarioDto] })
  async catalogo(): Promise<RegimenTributarioDto[]> {
    return (await this.regimenes.catalogo()).map(aRegimenDto);
  }
}
