import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Cuenta } from '@contabilidad/entities/cuenta.entity';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import {
  CategoriaGastoDto,
  CrearCategoriaGastoDto,
  FiltroCategoriasGastoDto,
} from '../dto/categoria-gasto.dto';
import { CategoriaGasto } from '../entities/categoria-gasto.entity';
import { crearCategoriaGasto } from '../utils/categorias-gasto';

function aDto(categoria: CategoriaGasto): CategoriaGastoDto {
  const cuenta = categoria.cuenta!;
  return {
    idCategoriaGasto: categoria.idCategoriaGasto,
    nombre: categoria.nombre,
    activa: categoria.idEstado === 1,
    cuenta: {
      idCuenta: cuenta.idCuenta,
      codigo: cuenta.codigo,
      nombre: cuenta.nombre,
    },
  };
}

/**
 * Categorías de gasto del negocio de la sesión (spec §4.3, decisión 40). Crear una crea su
 * subcuenta `5.2.1.NN`; renombrar cambia categoría y subcuenta; desactivar no toca la cuenta.
 */
@Injectable()
export class CategoriaGastoService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(filtro: FiltroCategoriasGastoDto): Promise<CategoriaGastoDto[]> {
    const categorias = await this.negocios.para(CategoriaGasto).find({
      where: filtro.incluirInactivas ? {} : { idEstado: 1 },
      relations: { cuenta: true },
      order: { cuenta: { codigo: 'ASC' } },
    });
    return categorias.map(aDto);
  }

  async crear(dto: CrearCategoriaGastoDto): Promise<CategoriaGastoDto> {
    const idNegocio = idNegocioDelContexto(this.contexto);
    const creada = await this.dataSource.transaction((manager) =>
      crearCategoriaGasto(manager, idNegocio, dto.nombre),
    );
    return this.obtener(creada.idCategoriaGasto);
  }

  /** Renombra la categoría y su subcuenta (el código contable no cambia). */
  async renombrar(id: number, nombre: string): Promise<CategoriaGastoDto> {
    const categoria = await this.encontrar(id);
    if (categoria.nombre.toLowerCase() !== nombre.toLowerCase()) {
      await this.exigirNombreLibre(nombre);
    }
    await this.dataSource.transaction(async (manager) => {
      const categorias = manager.getRepository(CategoriaGasto);
      const cuentas = manager.getRepository(Cuenta);
      // `create()`: el subscriber solo audita instancias de entidad, no objetos planos.
      await categorias.save(
        categorias.create({ idCategoriaGasto: id, nombre }),
      );
      await cuentas.save(
        cuentas.create({ idCuenta: categoria.idCuenta, nombre }),
      );
    });
    return this.obtener(id);
  }

  /** Desactiva: la cuenta y sus asientos siguen donde están. */
  async desactivar(id: number): Promise<CategoriaGastoDto> {
    await this.encontrar(id);
    const repositorio = this.dataSource.getRepository(CategoriaGasto);
    await repositorio.save(
      repositorio.create({ idCategoriaGasto: id, idEstado: 0 }),
    );
    return this.obtener(id);
  }

  async reactivar(id: number): Promise<CategoriaGastoDto> {
    const categoria = await this.encontrar(id);
    await this.exigirNombreLibre(categoria.nombre);
    const repositorio = this.dataSource.getRepository(CategoriaGasto);
    await repositorio.save(
      repositorio.create({ idCategoriaGasto: id, idEstado: 1 }),
    );
    return this.obtener(id);
  }

  private async obtener(id: number): Promise<CategoriaGastoDto> {
    return aDto(await this.encontrar(id));
  }

  /** 404 si no existe o es de otro negocio. */
  private async encontrar(id: number): Promise<CategoriaGasto> {
    const categoria = await this.negocios.para(CategoriaGasto).findOne({
      where: { idCategoriaGasto: id },
      relations: { cuenta: true },
    });
    if (!categoria) {
      throw new NotFoundException('No se encontró la categoría de gasto.');
    }
    return categoria;
  }

  private async exigirNombreLibre(nombre: string): Promise<void> {
    const repetida = await this.negocios
      .para(CategoriaGasto)
      .createQueryBuilder('c')
      .andWhere('c.idEstado = 1')
      .andWhere('lower(c.nombre) = lower(:nombre)', { nombre })
      .getExists();
    if (repetida) {
      throw new ConflictException(
        'Ya existe una categoría de gasto con ese nombre.',
      );
    }
  }
}
