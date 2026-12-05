import {
  Body,
  Controller,
  Module,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional } from 'class-validator';
import { Decimal } from 'decimal.js';
import { DataSource, EntityTarget } from 'typeorm';
import { BaseAnulableEntity } from '../../src/common/entities';
import { anularRegistro } from '../../src/common/utils/anulacion.util';
import { NegocioRepositoryFactory } from '../../src/common/utils/negocio-repository.factory';
import { Compra } from '../../src/compras/entities/compra.entity';
import { AsientoDetalle } from '../../src/contabilidad/entities/asiento-detalle.entity';
import { Asiento } from '../../src/contabilidad/entities/asiento.entity';
import { Gasto } from '../../src/gastos/entities/gasto.entity';
import { AjusteInventario } from '../../src/inventario/entities/ajuste-inventario.entity';
import { SoloAutenticado } from '../../src/seguridad/permiso/decorators/solo-autenticado.decorator';
import { Venta } from '../../src/ventas/entities/venta.entity';

export class AsientoDePruebaDto {
  @Type(() => Number)
  @IsInt()
  idCompra!: number;

  @Type(() => Number)
  @IsInt()
  idCuentaDebe!: number;

  @Type(() => Number)
  @IsInt()
  idProducto!: number;

  @Type(() => Number)
  @IsInt()
  idCuentaHaber!: number;

  @Type(() => Number)
  @IsInt()
  numero!: number;

  /** Para probar que el subscriber rechaza una fila de otro negocio. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  idNegocio?: number;
}

const DOCUMENTOS = {
  compra: { entidad: Compra, id: 'idCompra' },
  venta: { entidad: Venta, id: 'idVenta' },
  gasto: { entidad: Gasto, id: 'idGasto' },
  ajuste_inventario: { entidad: AjusteInventario, id: 'idAjusteInventario' },
} as const;

export class AnularDePruebaDto {
  @IsIn(Object.keys(DOCUMENTOS))
  tabla!: keyof typeof DOCUMENTOS;

  @Type(() => Number)
  @IsInt()
  id!: number;
}

/**
 * Solo de prueba (D5): escribe por los caminos que usarán D6 a D11, dentro de una sesión, para
 * probar el subscriber con la base inmutable (R1) y la anulación por `anularRegistro`.
 */
@SoloAutenticado()
@Controller('prueba-nucleo')
export class ControladorNucleoPrueba {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly negocios: NegocioRepositoryFactory,
  ) {}

  /** Asiento cuadrado con `save(repositorio.create(...))`: el subscriber pone negocio y usuario. */
  @Post('asiento')
  asiento(@Body() dto: AsientoDePruebaDto): Promise<Asiento> {
    return this.dataSource.transaction(async (manager) => {
      const asientos = manager.getRepository(Asiento);
      const asiento = await asientos.save(
        asientos.create({
          ...(dto.idNegocio !== undefined ? { idNegocio: dto.idNegocio } : {}),
          numero: dto.numero,
          fecha: '2026-12-01',
          glosa: 'Asiento de prueba',
          tipo: 'AUTOMATICO',
          idCompra: dto.idCompra,
        }),
      );
      const lineas = manager.getRepository(AsientoDetalle);
      await lineas.save([
        lineas.create({
          idAsiento: asiento.idAsiento,
          idCuenta: dto.idCuentaDebe,
          usaAuxiliarProducto: true,
          idProducto: dto.idProducto,
          debe: new Decimal(100),
          haber: new Decimal(0),
        }),
        lineas.create({
          idAsiento: asiento.idAsiento,
          idCuenta: dto.idCuentaHaber,
          usaAuxiliarProducto: false,
          idProducto: null,
          debe: new Decimal(0),
          haber: new Decimal(100),
        }),
      ]);
      return asiento;
    });
  }

  /** Anula una cabecera como lo harán D8 a D11: instancia leída y `anularRegistro`. */
  @Post('anular')
  anular(@Body() dto: AnularDePruebaDto): Promise<BaseAnulableEntity> {
    const { entidad, id } = DOCUMENTOS[dto.tabla];
    return this.dataSource.transaction(async (manager) => {
      const documento = await this.negocios
        .para(entidad as EntityTarget<BaseAnulableEntity>, manager)
        .findOne({ where: { [id]: dto.id } });
      if (!documento)
        throw new NotFoundException('No se encontró el documento.');
      return anularRegistro(
        manager,
        documento,
        'Error de carga',
        'el documento',
      );
    });
  }
}

@Module({ controllers: [ControladorNucleoPrueba] })
export class ModuloNucleoPrueba {}
