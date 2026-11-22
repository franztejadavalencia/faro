import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SoloAutenticado } from '@seguridad/permiso/decorators/solo-autenticado.decorator';
import { RegimenTributarioDto } from '../dto/negocio.dto';
import { aRegimenDto } from '../services/negocio.service';
import { RegimenService } from '../services/regimen.service';

/** Catálogo global de regímenes (spec §5.1): no es dato de ningún negocio. */
@ApiTags('negocio')
@ApiBearerAuth()
@Controller('regimenes-tributarios')
export class RegimenTributarioController {
  constructor(private readonly regimenes: RegimenService) {}

  @Get()
  @SoloAutenticado()
  @ApiOperation({ summary: 'Regímenes tributarios con sus tasas' })
  @ApiOkResponse({ type: [RegimenTributarioDto] })
  async catalogo(): Promise<RegimenTributarioDto[]> {
    return (await this.regimenes.catalogo()).map(aRegimenDto);
  }
}
