import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, In } from 'typeorm';
import { PaginaDe } from '@common/dto/paginacion.dto';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Persona } from '@seguridad/entities/persona.entity';
import { Usuario } from '@seguridad/entities/usuario.entity';
import {
  escaparLike,
  PersonaService,
} from '@seguridad/persona/services/persona.service';
import { nombreCompleto } from '@seguridad/utils/nombre-completo';
import {
  ActualizarProveedorDto,
  CrearProveedorDto,
  FiltroProveedoresDto,
  PersonaParaProveedorDto,
  ProveedorDto,
} from '../dto/proveedor.dto';
import { Proveedor } from '../entities/proveedor.entity';
import { datosDePagina } from '../utils/numeros';

function aDto(proveedor: Proveedor): ProveedorDto {
  const persona = proveedor.persona!;
  return {
    idProveedor: proveedor.idProveedor,
    idPersona: proveedor.idPersona,
    nombre: nombreCompleto(persona),
    tipo: persona.tipo,
    tipoDocumento: persona.tipoDocumento,
    documento: persona.documento,
    correo: persona.correo,
    telefono: persona.telefono,
    notas: proveedor.notas,
    activo: proveedor.idEstado === 1,
  };
}

/**
 * Proveedores del negocio de la sesión (decisión 43): solo los datos comerciales; el nombre, el
 * documento y el contacto viven en `persona`. Una persona nueva y su proveedor se crean en una
 * sola transacción.
 */
@Injectable()
export class ProveedorService {
  constructor(
    private readonly negocios: NegocioRepositoryFactory,
    private readonly personas: PersonaService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(filtro: FiltroProveedoresDto): Promise<PaginaDe<ProveedorDto>> {
    const { pagina, tamano, saltar } = datosDePagina(filtro);
    const consulta = this.negocios
      .para(Proveedor)
      .createQueryBuilder('v')
      .innerJoinAndSelect('v.persona', 'p');
    if (!filtro.incluirInactivos) consulta.andWhere('v.idEstado = 1');
    if (filtro.q) {
      const patron = `%${escaparLike(filtro.q)}%`;
      consulta.andWhere(
        new Brackets((q) =>
          q
            .where(
              "concat_ws(' ', p.nombre, p.paterno, p.materno) ILIKE :patron",
              { patron },
            )
            .orWhere('p.documento ILIKE :patron', { patron }),
        ),
      );
    }
    const [proveedores, total] = await consulta
      .orderBy('p.nombre', 'ASC')
      .addOrderBy('v.idProveedor', 'ASC')
      .skip(saltar)
      .take(tamano)
      .getManyAndCount();
    return { items: proveedores.map(aDto), total, pagina, tamano };
  }

  async obtener(id: number): Promise<ProveedorDto> {
    return aDto(await this.encontrar(id));
  }

  /** Personas del negocio por documento o nombre, con la marca `esProveedor`. */
  async buscarPersonas(texto: string): Promise<PersonaParaProveedorDto[]> {
    const encontradas = await this.personas.buscarPersonas(texto);
    if (encontradas.length === 0) return [];
    const proveedores = await this.negocios.para(Proveedor).find({
      where: {
        idPersona: In(encontradas.map((p) => p.idPersona)),
        idEstado: 1,
      },
      select: { idProveedor: true, idPersona: true },
    });
    const ya = new Set(proveedores.map((v) => v.idPersona));
    return encontradas.map((p) => ({
      idPersona: p.idPersona,
      nombre: nombreCompleto(p),
      tipo: p.tipo,
      tipoDocumento: p.tipoDocumento,
      documento: p.documento,
      correo: p.correo,
      telefono: p.telefono,
      esProveedor: ya.has(p.idPersona),
    }));
  }

  async crear(dto: CrearProveedorDto): Promise<ProveedorDto> {
    if ((dto.idPersona === undefined) === (dto.persona === undefined)) {
      throw new BadRequestException(
        'Indique una persona existente (`idPersona`) o los datos de una nueva (`persona`), no ambas.',
      );
    }
    const idProveedor = await this.dataSource.transaction(async (manager) => {
      let idPersona: number;
      if (dto.idPersona !== undefined) {
        const persona = await this.negocios
          .para(Persona, manager)
          .requireActiveEntity({ idPersona: dto.idPersona }, 'la persona');
        idPersona = persona.idPersona;
      } else {
        idPersona = (await this.personas.crear(dto.persona!, manager))
          .idPersona;
      }
      await this.exigirPersonaLibre(idPersona);
      const repositorio = manager.getRepository(Proveedor);
      const creado = await repositorio.save(
        repositorio.create({ idPersona, notas: dto.notas || null }),
      );
      return creado.idProveedor;
    });
    return this.obtener(idProveedor);
  }

  async actualizar(
    id: number,
    dto: ActualizarProveedorDto,
  ): Promise<ProveedorDto> {
    const proveedor = await this.encontrar(id);
    if (dto.persona !== undefined) {
      // Los datos de un usuario se editan en Usuarios, con su regla de jerarquía (B7, decisión 187).
      const esUsuario = await this.negocios
        .para(Usuario)
        .exists({ where: { idPersona: proveedor.idPersona, idEstado: 1 } });
      if (esUsuario) {
        throw new ConflictException(
          'Esta persona es un usuario del negocio: sus datos se editan en Usuarios.',
        );
      }
    }
    await this.dataSource.transaction(async (manager) => {
      if (dto.persona !== undefined) {
        const persona = proveedor.persona!;
        if (
          persona.tipo === 'JURIDICA' &&
          (dto.persona.paterno || dto.persona.materno)
        ) {
          throw new BadRequestException(
            'Una persona jurídica no lleva apellidos: use la razón social como nombre.',
          );
        }
        await this.personas.actualizarContacto(persona, dto.persona, manager);
      }
      if (dto.notas !== undefined) {
        const repositorio = manager.getRepository(Proveedor);
        await repositorio.save(
          repositorio.create({ idProveedor: id, notas: dto.notas || null }),
        );
      }
    });
    return this.obtener(id);
  }

  /** Desactiva el proveedor; la persona y las compras que lo usan no se tocan. */
  async desactivar(id: number): Promise<ProveedorDto> {
    await this.encontrar(id);
    const repositorio = this.dataSource.getRepository(Proveedor);
    await repositorio.save(
      repositorio.create({ idProveedor: id, idEstado: 0 }),
    );
    return this.obtener(id);
  }

  async reactivar(id: number): Promise<ProveedorDto> {
    const proveedor = await this.encontrar(id);
    if (proveedor.persona!.idEstado !== 1) {
      throw new ConflictException('La persona del proveedor está desactivada.');
    }
    await this.exigirPersonaLibre(proveedor.idPersona);
    const repositorio = this.dataSource.getRepository(Proveedor);
    await repositorio.save(
      repositorio.create({ idProveedor: id, idEstado: 1 }),
    );
    return this.obtener(id);
  }

  /** 404 si no existe o es de otro negocio. */
  private async encontrar(id: number): Promise<Proveedor> {
    const proveedor = await this.negocios.para(Proveedor).findOne({
      where: { idProveedor: id },
      relations: { persona: true },
    });
    if (!proveedor) {
      throw new NotFoundException('No se encontró el proveedor.');
    }
    return proveedor;
  }

  private async exigirPersonaLibre(idPersona: number): Promise<void> {
    const repetido = await this.negocios
      .para(Proveedor)
      .exists({ where: { idPersona, idEstado: 1 } });
    if (repetido) {
      throw new ConflictException('Esa persona ya es un proveedor activo.');
    }
  }
}
