import {
  BadRequestException,
  Body,
  Controller,
  Module,
  Post,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { DataSource } from 'typeorm';
import { PlataformaModule } from '../../src/plataforma/plataforma.module';
import { CorrelativoService } from '../../src/plataforma/services/correlativo.service';
import { PeriodoService } from '../../src/plataforma/services/periodo.service';
import { SoloAutenticado } from '../../src/seguridad/permiso/decorators/solo-autenticado.decorator';

export class DocumentoDePruebaDto {
  /** Sin validar el formato aquí: lo valida `PeriodoService`. */
  @IsString()
  fecha!: string;

  /** Falla después de tomar el número, para probar que no deja huecos. */
  @IsOptional()
  @IsBoolean()
  fallar?: boolean;
}

export interface DocumentoDePrueba {
  idPeriodo: number;
  anio: number;
  mes: number;
  numero: number;
}

/**
 * Solo de prueba (D1): un «documento» que sigue los pasos 1 y 3 de
 * `architecture.md` §9 dentro de una transacción, como lo harán D6 a D9.
 */
@SoloAutenticado()
@Controller('prueba')
export class ControladorDocumentoPrueba {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly periodos: PeriodoService,
    private readonly correlativos: CorrelativoService,
  ) {}

  @Post('documento')
  registrar(@Body() dto: DocumentoDePruebaDto): Promise<DocumentoDePrueba> {
    return this.dataSource.transaction(async (manager) => {
      const periodo = await this.periodos.asegurarAbierto(manager, dto.fecha);
      const numero = await this.correlativos.siguiente(manager, 'VENTA');
      if (dto.fallar) {
        throw new BadRequestException('Fallo de prueba después del número.');
      }
      return {
        idPeriodo: periodo.idPeriodo,
        anio: periodo.anio,
        mes: periodo.mes,
        numero,
      };
    });
  }
}

@Module({
  imports: [PlataformaModule],
  controllers: [ControladorDocumentoPrueba],
})
export class ModuloDocumentoPrueba {}
