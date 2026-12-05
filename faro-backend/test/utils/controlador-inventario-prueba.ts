import { Body, Controller, Module, Post } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Decimal } from 'decimal.js';
import { DataSource } from 'typeorm';
import { InventarioModule } from '../../src/inventario/inventario.module';
import { InventarioService } from '../../src/inventario/services/inventario.service';
import {
  TIPOS_ORIGEN_KARDEX,
  TipoOrigenKardex,
} from '../../src/inventario/types/inventario.types';
import { PlataformaModule } from '../../src/plataforma/plataforma.module';
import { SucursalService } from '../../src/plataforma/services/sucursal.service';
import { SoloAutenticado } from '../../src/seguridad/permiso/decorators/solo-autenticado.decorator';

export class OrigenDePruebaDto {
  @IsIn(TIPOS_ORIGEN_KARDEX)
  tipo!: TipoOrigenKardex;

  @IsInt()
  id!: number;
}

export class MovimientoDePruebaDto {
  @IsIn(['ENTRADA', 'SALIDA'])
  tipo!: 'ENTRADA' | 'SALIDA';

  @IsInt()
  idProducto!: number;

  @IsString()
  cantidad!: string;

  /** Solo en una entrada. */
  @IsOptional()
  @IsString()
  valor?: string;

  @IsOptional()
  @IsString()
  costoUnitario?: string;

  @ValidateNested()
  @Type(() => OrigenDePruebaDto)
  origen!: OrigenDePruebaDto;
}

export class MoverDePruebaDto {
  /** Por defecto, la principal del negocio de la sesión. */
  @IsOptional()
  @IsInt()
  idSucursal?: number;

  @IsString()
  fecha!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MovimientoDePruebaDto)
  movimientos!: MovimientoDePruebaDto[];
}

export class AnularDePruebaDto {
  @IsString()
  fechaOriginal!: string;

  @IsArray()
  @IsInt({ each: true })
  idProductos!: number[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrigenDePruebaDto)
  origenes!: OrigenDePruebaDto[];
}

/**
 * Solo de prueba (D7): mueve stock con `InventarioService`, con sesión y en una transacción, como
 * lo harán los documentos de D8 a D10 (pasos 2 y 4 de §9).
 */
@SoloAutenticado()
@Controller('prueba-inventario')
export class ControladorInventarioPrueba {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly inventario: InventarioService,
    private readonly sucursales: SucursalService,
  ) {}

  @Post('mover')
  mover(@Body() dto: MoverDePruebaDto): Promise<{ valores: string[] }> {
    return this.dataSource.transaction(async (manager) => {
      const idSucursal =
        dto.idSucursal ?? (await this.sucursales.principal(manager)).idSucursal;
      const bloqueadas = await this.inventario.bloquearExistencias(manager, {
        idSucursal,
        idProductos: dto.movimientos.map((m) => m.idProducto),
        fecha: dto.fecha,
      });
      const valores: string[] = [];
      for (const m of dto.movimientos) {
        const registrado =
          m.tipo === 'ENTRADA'
            ? await this.inventario.registrarEntrada(manager, bloqueadas, {
                idProducto: m.idProducto,
                cantidad: new Decimal(m.cantidad),
                valor: new Decimal(m.valor ?? '0'),
                costoUnitario: new Decimal(m.costoUnitario ?? '0'),
                origen: m.origen,
              })
            : await this.inventario.registrarSalida(manager, bloqueadas, {
                idProducto: m.idProducto,
                cantidad: new Decimal(m.cantidad),
                origen: m.origen,
              });
        valores.push(registrado.valor.toFixed(2));
      }
      return { valores };
    });
  }

  @Post('anular')
  anular(
    @Body() dto: AnularDePruebaDto,
  ): Promise<{ fecha: string; valores: string[] }> {
    return this.dataSource.transaction(async (manager) => {
      const { idSucursal } = await this.sucursales.principal(manager);
      const bloqueadas = await this.inventario.bloquearParaAnular(manager, {
        idSucursal,
        idProductos: dto.idProductos,
        fechaOriginal: dto.fechaOriginal,
      });
      const valores: string[] = [];
      for (const origen of dto.origenes) {
        const revertido = await this.inventario.revertirMovimientos(
          manager,
          bloqueadas,
          origen,
        );
        valores.push(revertido.valor.toFixed(2));
      }
      return { fecha: bloqueadas.fecha, valores };
    });
  }
}

@Module({
  imports: [InventarioModule, PlataformaModule],
  controllers: [ControladorInventarioPrueba],
})
export class ModuloInventarioPrueba {}
