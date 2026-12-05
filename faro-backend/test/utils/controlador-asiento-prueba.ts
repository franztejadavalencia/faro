import { Body, Controller, Module, Post } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Decimal } from 'decimal.js';
import { DataSource } from 'typeorm';
import { ContabilidadModule } from '../../src/contabilidad/contabilidad.module';
import type { CodigoSistema } from '../../src/contabilidad/constants/plan-cuentas.constants';
import { Asiento } from '../../src/contabilidad/entities/asiento.entity';
import { AsientoService } from '../../src/contabilidad/services/asiento.service';
import {
  AsientoConstruido,
  TIPOS_ORIGEN_ASIENTO,
  TipoOrigenAsiento,
} from '../../src/contabilidad/types/asiento.types';
import { SoloAutenticado } from '../../src/seguridad/permiso/decorators/solo-autenticado.decorator';
import { insertar } from './nucleo-de-prueba';

export class LineaDePruebaDto {
  @IsOptional()
  @IsString()
  codigoSistema?: string;

  @IsOptional()
  @IsInt()
  idCuenta?: number;

  @IsOptional()
  @IsInt()
  idProducto?: number;

  @IsString()
  debe!: string;

  @IsString()
  haber!: string;
}

export class RegistrarDePruebaDto {
  /** Fila de `compra` que se inserta **en la misma transacción** (para ver que no queda). */
  @IsOptional()
  @IsObject()
  compra?: Record<string, unknown>;

  /** O una compra que ya existe. */
  @IsOptional()
  @IsInt()
  idCompra?: number;

  @IsString()
  fecha!: string;

  @IsString()
  glosa!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LineaDePruebaDto)
  lineas!: LineaDePruebaDto[];
}

export class RevertirDePruebaDto {
  @IsInt()
  idAsiento!: number;

  @IsString()
  fecha!: string;
}

export class DocumentoDePruebaDto {
  @IsIn(TIPOS_ORIGEN_ASIENTO)
  tipo!: TipoOrigenAsiento;

  @IsInt()
  id!: number;
}

/** Las líneas de un constructor, como viajan en el cuerpo del pedido. */
export const lineasDto = (construido: AsientoConstruido): LineaDePruebaDto[] =>
  construido.lineas.map(({ cuenta, idProducto, debe, haber }) => ({
    ...cuenta,
    ...(idProducto !== null ? { idProducto } : {}),
    debe: debe.toFixed(2),
    haber: haber.toFixed(2),
  }));

/**
 * Solo de prueba (D6): llama a `AsientoService` con sesión y dentro de una transacción, como lo
 * harán los documentos de D8 a D11.
 */
@SoloAutenticado()
@Controller('prueba-asiento')
export class ControladorAsientoPrueba {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly asientos: AsientoService,
  ) {}

  @Post('registrar')
  registrar(
    @Body() dto: RegistrarDePruebaDto,
  ): Promise<{ idCompra: number; asiento: Asiento | null }> {
    return this.dataSource.transaction(async (manager) => {
      const idCompra = dto.compra
        ? await insertar(manager, 'compra', dto.compra)
        : (dto.idCompra as number);
      const asiento = await this.asientos.registrar(manager, {
        origen: { tipo: 'COMPRA', id: idCompra },
        fecha: dto.fecha,
        construido: {
          glosa: dto.glosa,
          lineas: dto.lineas.map((l) => ({
            cuenta:
              l.idCuenta !== undefined
                ? { idCuenta: l.idCuenta }
                : { codigoSistema: l.codigoSistema as CodigoSistema },
            idProducto: l.idProducto ?? null,
            debe: new Decimal(l.debe),
            haber: new Decimal(l.haber),
          })),
        },
      });
      return { idCompra, asiento };
    });
  }

  @Post('revertir')
  revertir(@Body() dto: RevertirDePruebaDto): Promise<Asiento> {
    return this.dataSource.transaction((manager) =>
      this.asientos.revertir(manager, dto),
    );
  }

  @Post('del-documento')
  async delDocumento(
    @Body() dto: DocumentoDePruebaDto,
  ): Promise<{ asiento: Asiento | null }> {
    return {
      asiento: await this.asientos.delDocumento(this.dataSource.manager, dto),
    };
  }
}

@Module({
  imports: [ContabilidadModule],
  controllers: [ControladorAsientoPrueba],
})
export class ModuloAsientoPrueba {}
