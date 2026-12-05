import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { RequestContextService } from '@common/services/request-context.service';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { idNegocioDelContexto } from '@plataforma/services/contexto-negocio';
import { escaparLike } from '@seguridad/persona/services/persona.service';
import { CrearLineaDto, FiltroLineasDto, LineaDto } from '../dto/linea.dto';
import { Linea } from '../entities/linea.entity';
import { Producto } from '../entities/producto.entity';
import { ProrrateoLinea } from '../entities/prorrateo-linea.entity';
import { datosDePagina } from '../utils/numeros';

const aDto = (linea: Linea): LineaDto => ({
  idLinea: linea.idLinea,
  nombre: linea.nombre,
  activa: linea.idEstado === 1,
});

/** Líneas de productos del negocio de la sesión (spec §4.4). */
@Injectable()
export class LineaService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly contexto: RequestContextService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(filtro: FiltroLineasDto): Promise<PaginaDe<LineaDto>> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const consulta = this.negocios.para(Linea).createQueryBuilder('l');
    if (!filtro.incluirInactivas) consulta.andWhere('l.idEstado = 1');
    if (filtro.q) {
      consulta.andWhere('l.nombre ILIKE :patron', {
        patron: `%${escaparLike(filtro.q)}%`,
      });
    }
    const [lineas, total] = await consulta
      .orderBy('lower(l.nombre)', 'ASC')
      .addOrderBy('l.idLinea', 'ASC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();
    return { items: lineas.map(aDto), total, pagina, tamano };
  }

  async obtener(id: number): Promise<LineaDto> {
    return aDto(await this.encontrar(id));
  }

  async crear(dto: CrearLineaDto): Promise<LineaDto> {
    await this.exigirNombreLibre(dto.nombre);
    const repositorio = this.dataSource.getRepository(Linea);
    const creada = await repositorio.save(
      repositorio.create({ nombre: dto.nombre }),
    );
    return this.obtener(creada.idLinea);
  }

  async renombrar(id: number, nombre: string): Promise<LineaDto> {
    const linea = await this.encontrar(id);
    if (linea.nombre.toLowerCase() !== nombre.toLowerCase()) {
      await this.exigirNombreLibre(nombre);
    }
    const repositorio = this.dataSource.getRepository(Linea);
    // `create()`: el subscriber solo audita instancias de entidad, no objetos planos.
    await repositorio.save(repositorio.create({ idLinea: id, nombre }));
    return this.obtener(id);
  }

  /**
   * Desactiva la línea. Con productos activos, 409 (decisión 183). Su porcentaje de prorrateo se
   * desactiva con ella: el juego deja de sumar 100 y el cierre con `MANUAL_LINEA` lo rechaza
   * hasta un nuevo `PUT` (decisión 175).
   */
  async desactivar(id: number): Promise<LineaDto> {
    await this.encontrar(id);
    const hayProductos = await this.negocios
      .para(Producto)
      .exists({ where: { idLinea: id, idEstado: 1 } });
    if (hayProductos) {
      throw new ConflictException(
        'La línea tiene productos activos: mueva o desactive sus productos primero.',
      );
    }
    const idUsuario = this.contexto.obtenerIdUsuario() ?? null;
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        ProrrateoLinea,
        {
          idLinea: id,
          idEstado: 1,
          idNegocio: idNegocioDelContexto(this.contexto),
        },
        { idEstado: 0, usuarioModificacion: idUsuario },
      );
      const lineas = manager.getRepository(Linea);
      await lineas.save(lineas.create({ idLinea: id, idEstado: 0 }));
    });
    return this.obtener(id);
  }

  async reactivar(id: number): Promise<LineaDto> {
    const linea = await this.encontrar(id);
    await this.exigirNombreLibre(linea.nombre, id);
    const repositorio = this.dataSource.getRepository(Linea);
    await repositorio.save(repositorio.create({ idLinea: id, idEstado: 1 }));
    return this.obtener(id);
  }

  /** 404 si no existe o es de otro negocio. */
  private async encontrar(id: number): Promise<Linea> {
    const linea = await this.negocios
      .para(Linea)
      .findOne({ where: { idLinea: id } });
    if (!linea) throw new NotFoundException('No se encontró la línea.');
    return linea;
  }

  private async exigirNombreLibre(
    nombre: string,
    excepto?: number,
  ): Promise<void> {
    const consulta = this.negocios
      .para(Linea)
      .createQueryBuilder('l')
      .andWhere('l.idEstado = 1')
      .andWhere('lower(l.nombre) = lower(:nombre)', { nombre });
    if (excepto !== undefined) {
      consulta.andWhere('l.idLinea <> :excepto', { excepto });
    }
    if (await consulta.getExists()) {
      throw new ConflictException('Ya existe una línea con ese nombre.');
    }
  }
}
