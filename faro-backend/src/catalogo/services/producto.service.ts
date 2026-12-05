import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager } from 'typeorm';
import { Decimal } from 'decimal.js';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Existencia } from '@inventario/entities/existencia.entity';
import { escaparLike } from '@seguridad/persona/services/persona.service';
import {
  ActualizarProductoDto,
  CrearProductoDto,
  FiltroProductosDto,
  ProductoDto,
} from '../dto/producto.dto';
import { Linea } from '../entities/linea.entity';
import { Producto, UnidadProducto } from '../entities/producto.entity';
import { aCantidad, aCosto, aMonto, datosDePagina } from '../utils/numeros';
import { errorDeStockMinimo } from '../utils/producto';

const CERO = new Decimal(0);

/** El producto con su existencia de la sucursal principal (sin fila: todo en 0). */
function aDto(producto: Producto, existencia?: Existencia): ProductoDto {
  const linea = producto.linea!;
  return {
    idProducto: producto.idProducto,
    codigo: producto.codigo,
    nombre: producto.nombre,
    unidad: producto.unidad,
    precioVenta: aMonto(producto.precioVenta),
    stockMinimo: aCantidad(producto.stockMinimo),
    activo: producto.idEstado === 1,
    linea: {
      idLinea: linea.idLinea,
      nombre: linea.nombre,
      activa: linea.idEstado === 1,
    },
    stock: aCantidad(existencia?.cantidad ?? CERO),
    costoPromedio: aCosto(existencia?.costoPromedio ?? CERO),
    valor: aMonto(existencia?.valor ?? CERO),
  };
}

/**
 * Productos del catálogo del negocio de la sesión (spec §4.4). El producto no guarda costos: el
 * stock, el costo promedio y el valor salen de su `existencia` en la sucursal principal (D7,
 * decisiones 182 y 197); el controlador omite los dos últimos sin `ver_costos`.
 */
@Injectable()
export class ProductoService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(filtro: FiltroProductosDto): Promise<PaginaDe<ProductoDto>> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const consulta = this.negocios
      .para(Producto)
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.linea', 'l');
    if (!filtro.incluirInactivos) consulta.andWhere('p.idEstado = 1');
    if (filtro.idLinea !== undefined) {
      consulta.andWhere('p.idLinea = :idLinea', { idLinea: filtro.idLinea });
    }
    if (filtro.q) {
      const patron = `%${escaparLike(filtro.q)}%`;
      consulta.andWhere(
        new Brackets((q) =>
          q
            .where('p.codigo ILIKE :patron', { patron })
            .orWhere('p.nombre ILIKE :patron', { patron }),
        ),
      );
    }
    const [productos, total] = await consulta
      .orderBy('p.nombre', 'ASC')
      .addOrderBy('p.idProducto', 'ASC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();
    // Segunda consulta, sin join: con `skip/take` y joins TypeORM pagina mal (D4).
    const existencias = await this.existenciasDe(
      productos.map((p) => p.idProducto),
    );
    return {
      items: productos.map((p) => aDto(p, existencias.get(p.idProducto))),
      total,
      pagina,
      tamano,
    };
  }

  async obtener(id: number): Promise<ProductoDto> {
    const producto = await this.encontrar(id);
    const existencias = await this.existenciasDe([id]);
    return aDto(producto, existencias.get(id));
  }

  async crear(dto: CrearProductoDto): Promise<ProductoDto> {
    const unidad = dto.unidad ?? 'UNIDAD';
    const stockMinimo = new Decimal(dto.stockMinimo ?? '0');
    this.exigirStockMinimo(unidad, stockMinimo);
    await this.exigirLineaActiva(dto.idLinea);
    await this.exigirCodigoLibre(dto.codigo);
    const repositorio = this.dataSource.getRepository(Producto);
    const creado = await repositorio.save(
      repositorio.create({
        idLinea: dto.idLinea,
        codigo: dto.codigo,
        nombre: dto.nombre,
        unidad,
        precioVenta: new Decimal(dto.precioVenta),
        stockMinimo,
      }),
    );
    return this.obtener(creado.idProducto);
  }

  async actualizar(
    id: number,
    dto: ActualizarProductoDto,
  ): Promise<ProductoDto> {
    const producto = await this.encontrar(id);
    const unidad: UnidadProducto = dto.unidad ?? producto.unidad;
    const stockMinimo =
      dto.stockMinimo !== undefined
        ? new Decimal(dto.stockMinimo)
        : producto.stockMinimo;
    this.exigirStockMinimo(unidad, stockMinimo);
    if (dto.idLinea !== undefined && dto.idLinea !== producto.idLinea) {
      await this.exigirLineaActiva(dto.idLinea);
    }
    if (
      dto.codigo !== undefined &&
      dto.codigo.toLowerCase() !== producto.codigo.toLowerCase()
    ) {
      await this.exigirCodigoLibre(dto.codigo, id);
    }
    const repositorio = this.dataSource.getRepository(Producto);
    // `create()`: el subscriber solo audita instancias de entidad, no objetos planos.
    await repositorio.save(
      repositorio.create({
        idProducto: id,
        idLinea: dto.idLinea ?? producto.idLinea,
        codigo: dto.codigo ?? producto.codigo,
        nombre: dto.nombre ?? producto.nombre,
        unidad,
        precioVenta:
          dto.precioVenta !== undefined
            ? new Decimal(dto.precioVenta)
            : producto.precioVenta,
        stockMinimo,
      }),
    );
    return this.obtener(id);
  }

  /**
   * Desactiva el producto si no tiene stock (decisión 183): 409 si lo tiene, para que se ajuste a 0
   * antes. Bloquea el producto (`FOR UPDATE`): `InventarioService` lo lee `FOR SHARE` en todo
   * movimiento, así un documento en curso y la desactivación se esperan (decisión 198).
   */
  async desactivar(id: number): Promise<ProductoDto> {
    await this.dataSource.transaction(async (manager: EntityManager) => {
      const producto = await this.negocios.para(Producto, manager).findOne({
        where: { idProducto: id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!producto) throw new NotFoundException('No se encontró el producto.');
      const existencias = await this.negocios
        .para(Existencia, manager)
        .find({ where: { idProducto: id } });
      const stock = existencias.reduce((s, e) => s.plus(e.cantidad), CERO);
      if (stock.gt(0)) {
        throw new ConflictException(
          `El producto tiene stock (${stock.toFixed(3).replace('.', ',')}): ajústelo a 0 antes de desactivarlo.`,
        );
      }
      const repositorio = manager.getRepository(Producto);
      await repositorio.save(
        repositorio.create({ idProducto: id, idEstado: 0 }),
      );
    });
    return this.obtener(id);
  }

  /** Reactiva si su código sigue libre y su línea está activa. */
  async reactivar(id: number): Promise<ProductoDto> {
    const producto = await this.encontrar(id);
    if (producto.linea!.idEstado !== 1) {
      throw new ConflictException(
        'La línea del producto está desactivada: reactívela primero.',
      );
    }
    await this.exigirCodigoLibre(producto.codigo, id);
    const repositorio = this.dataSource.getRepository(Producto);
    await repositorio.save(repositorio.create({ idProducto: id, idEstado: 1 }));
    return this.obtener(id);
  }

  /** Existencias de la sucursal principal de los productos dados, por `idProducto`. */
  private async existenciasDe(
    ids: readonly number[],
  ): Promise<Map<number, Existencia>> {
    if (ids.length === 0) return new Map();
    const filas = await this.negocios
      .para(Existencia)
      .createQueryBuilder('e')
      .innerJoin('e.sucursal', 's')
      .andWhere('s.esPrincipal = true')
      .andWhere('e.idProducto IN (:...ids)', { ids: [...ids] })
      .getMany();
    return new Map(filas.map((e) => [e.idProducto, e]));
  }

  private exigirStockMinimo(unidad: UnidadProducto, stock: Decimal): void {
    const error = errorDeStockMinimo(unidad, stock);
    if (error) throw new BadRequestException(error);
  }

  /** 404 como si no existiera si la línea es de otro negocio o está desactivada. */
  private async exigirLineaActiva(idLinea: number): Promise<void> {
    await this.negocios
      .para(Linea)
      .requireActiveEntity({ idLinea }, 'la línea');
  }

  /** 404 si no existe o es de otro negocio. */
  private async encontrar(id: number): Promise<Producto> {
    const producto = await this.negocios.para(Producto).findOne({
      where: { idProducto: id },
      relations: { linea: true },
    });
    if (!producto) throw new NotFoundException('No se encontró el producto.');
    return producto;
  }

  private async exigirCodigoLibre(
    codigo: string,
    excepto?: number,
  ): Promise<void> {
    const consulta = this.negocios
      .para(Producto)
      .createQueryBuilder('p')
      .andWhere('p.idEstado = 1')
      .andWhere('lower(p.codigo) = lower(:codigo)', { codigo });
    if (excepto !== undefined) {
      consulta.andWhere('p.idProducto <> :excepto', { excepto });
    }
    if (await consulta.getExists()) {
      throw new ConflictException('Ya existe un producto con ese código.');
    }
  }
}
