import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import {
  TAMANO_PAGINA_MAXIMO,
  TAMANO_PAGINA_POR_DEFECTO,
} from '@common/dto/paginacion.dto';
import { Reloj } from '@common/reloj/reloj';
import { SegundoFactorService } from '@seguridad/auth/services/segundo-factor.service';
import { ROL_DUENO } from '@seguridad/permiso/constants/catalogo';
import { EVENTOS_BITACORA } from '@seguridad/constants/eventos-bitacora';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { UsuarioClaveService } from '@seguridad/usuario/services/usuario-clave.service';
import { ActorGestion } from '@seguridad/usuario/types/actor-gestion';
import { estaBloqueado } from '@seguridad/auth/services/intentos.service';
import { nombreCompleto } from '@seguridad/utils/nombre-completo';
import { Negocio } from '../../entities/negocio.entity';
import { BYTES_CLAVE_TEMPORAL } from '../constants/admin.constants';
import {
  ClaveTemporalDto,
  DuenoDto,
  FiltroNegociosDto,
  MotivoObligatorioDto,
  MotivoOpcionalDto,
  NegocioAdminDto,
  PaginaNegociosDto,
  Restablecer2faDuenoDto,
  RestablecerClaveDuenoDto,
  RegimenDeNegocioDto,
} from '../dto/admin.dto';
import { ReautenticacionAdminService } from './reautenticacion-admin.service';

/** `%` y `_` de lo escrito en la búsqueda no son comodines. */
const escaparLike = (texto: string): string => texto.replace(/[\\%_]/g, '\\$&');

/**
 * Admin de plataforma sobre los negocios (D16, spec §4.1 y §4.2). Solo **datos de cuenta**: el
 * negocio, su dueño y su estado; nada comercial (spec §2), y este servicio no importa ningún
 * módulo comercial. El dueño y el negocio salen siempre de una fila leída aquí por el `:id` de la
 * ruta: ningún DTO lleva un `idNegocio` ni un `idUsuario`. Cada acción queda en la bitácora **del
 * negocio afectado**, con el admin como autor.
 */
@Injectable()
export class AdminNegocioService {
  constructor(
    @InjectRepository(Negocio)
    private readonly negocios: Repository<Negocio>,
    @InjectRepository(Usuario)
    private readonly usuarios: Repository<Usuario>,
    private readonly dataSource: DataSource,
    private readonly reloj: Reloj,
    private readonly bitacora: BitacoraService,
    private readonly claves: UsuarioClaveService,
    private readonly segundo: SegundoFactorService,
    private readonly reautenticacion: ReautenticacionAdminService,
  ) {}

  async listar(filtro: FiltroNegociosDto): Promise<PaginaNegociosDto> {
    const pagina = filtro.pagina ?? 1;
    const tamano = Math.min(
      filtro.tamano ?? TAMANO_PAGINA_POR_DEFECTO,
      TAMANO_PAGINA_MAXIMO,
    );
    const consulta = this.negocios.createQueryBuilder('n');
    if (filtro.estado) {
      consulta.andWhere('n.estado = :estado', { estado: filtro.estado });
    }
    if (filtro.q) {
      consulta.andWhere(
        `(n.nombre ILIKE :q ESCAPE '\\' OR n.nit ILIKE :q ESCAPE '\\')`,
        { q: `%${escaparLike(filtro.q)}%` },
      );
    }
    const [filas, total] = await consulta
      .orderBy('n.nombre', 'ASC')
      .addOrderBy('n.idNegocio', 'ASC')
      .skip((pagina - 1) * tamano)
      .take(tamano)
      .getManyAndCount();
    return { items: await this.armar(filas), total, pagina, tamano };
  }

  async obtener(idNegocio: number): Promise<NegocioAdminDto> {
    const negocio = await this.cargar(idNegocio);
    return (await this.armar([negocio]))[0];
  }

  /** Suspende: el guard JWT lo respeta en el próximo request y el login, desde ya (decisión 30). */
  async suspender(
    idNegocio: number,
    dto: MotivoObligatorioDto,
    actor: ActorGestion,
  ): Promise<NegocioAdminDto> {
    await this.cambiarEstado(idNegocio, 'ACTIVO', 'SUSPENDIDO', actor);
    await this.bitacora.registrarEnNegocio(
      idNegocio,
      EVENTOS_BITACORA.NEGOCIO_SUSPENDIDO,
      { actor: actor.tipo, motivo: dto.motivo },
    );
    return this.obtener(idNegocio);
  }

  async activar(
    idNegocio: number,
    dto: MotivoOpcionalDto,
    actor: ActorGestion,
  ): Promise<NegocioAdminDto> {
    await this.cambiarEstado(idNegocio, 'SUSPENDIDO', 'ACTIVO', actor);
    await this.bitacora.registrarEnNegocio(
      idNegocio,
      EVENTOS_BITACORA.NEGOCIO_ACTIVADO,
      { actor: actor.tipo, ...this.motivo(dto.motivo) },
    );
    return this.obtener(idNegocio);
  }

  /**
   * Clave temporal **generada por el sistema** (12 caracteres hex), devuelta **una sola vez**:
   * no va a la bitácora, a la actividad ni a un log. El dueño debe cambiarla al entrar y sus
   * sesiones abiertas mueren (`UsuarioClaveService`). Pide el código 2FA del admin (A1).
   */
  async restablecerClave(
    idNegocio: number,
    dto: RestablecerClaveDuenoDto,
    actor: ActorGestion,
  ): Promise<ClaveTemporalDto> {
    const dueno = await this.cargarDueno(idNegocio);
    await this.reautenticacion.exigirCodigo(actor.idUsuario, dto.codigo);
    const claveTemporal = randomBytes(BYTES_CLAVE_TEMPORAL).toString('hex');
    await this.claves.restablecer(dueno, claveTemporal, actor, dto.motivo);
    return { claveTemporal };
  }

  async desbloquear(
    idNegocio: number,
    dto: MotivoOpcionalDto,
    actor: ActorGestion,
  ): Promise<DuenoDto> {
    const dueno = await this.cargarDueno(idNegocio);
    await this.claves.desbloquear(dueno, actor, dto.motivo);
    return this.aDueno(await this.cargarDueno(idNegocio));
  }

  /**
   * Apaga la 2FA del dueño (decisión 97): sin secreto ni códigos y `version_sesion + 1`; al
   * volver a entrar podrá enrolarla de nuevo. 409 si no la tenía activa. Pide el código 2FA del
   * admin (A1).
   */
  async restablecer2fa(
    idNegocio: number,
    dto: Restablecer2faDuenoDto,
    actor: ActorGestion,
  ): Promise<DuenoDto> {
    const dueno = await this.cargarDueno(idNegocio);
    if (!dueno.totpActivo) {
      throw new ConflictException(
        'El dueño no tiene la autenticación en dos pasos activa.',
      );
    }
    await this.reautenticacion.exigirCodigo(actor.idUsuario, dto.codigo);
    const version = await this.segundo.desactivar(
      dueno.idUsuario,
      actor.idUsuario,
    );
    if (version === null) {
      throw new ConflictException(
        'El dueño no tiene la autenticación en dos pasos activa.',
      );
    }
    await this.bitacora.registrarEnNegocio(
      idNegocio,
      EVENTOS_BITACORA.RESTABLECIMIENTO_2FA,
      {
        idUsuarioObjetivo: dueno.idUsuario,
        actor: actor.tipo,
        motivo: dto.motivo,
      },
    );
    return this.aDueno(await this.cargarDueno(idNegocio));
  }

  // ---------------------------------------------------------------------------

  private motivo(motivo: string | undefined): { motivo?: string } {
    return motivo ? { motivo } : {};
  }

  private async cargar(idNegocio: number): Promise<Negocio> {
    const negocio = await this.negocios.findOneBy({ idNegocio });
    if (!negocio) throw new NotFoundException('El negocio no existe.');
    return negocio;
  }

  /** Un solo `UPDATE` condicionado al estado anterior: dos peticiones no la hacen las dos. */
  private async cambiarEstado(
    idNegocio: number,
    desde: 'ACTIVO' | 'SUSPENDIDO',
    hacia: 'ACTIVO' | 'SUSPENDIDO',
    actor: ActorGestion,
  ): Promise<void> {
    await this.cargar(idNegocio);
    const resultado = await this.negocios
      .createQueryBuilder()
      .update(Negocio)
      .set({ estado: hacia, usuarioModificacion: actor.idUsuario })
      .where('id_negocio = :idNegocio', { idNegocio })
      .andWhere('estado = :desde', { desde })
      .returning('id_negocio')
      .execute();
    if ((resultado.raw as unknown[]).length === 0) {
      throw new ConflictException(
        hacia === 'SUSPENDIDO'
          ? 'El negocio ya está suspendido.'
          : 'El negocio ya está activo.',
      );
    }
  }

  /** El Dueño del negocio de la ruta: el usuario activo con el rol fijo. 404 si no hay. */
  private async cargarDueno(idNegocio: number): Promise<Usuario> {
    await this.cargar(idNegocio);
    const dueno = await this.consultaDuenos()
      .andWhere('u.idNegocio = :idNegocio', { idNegocio })
      .getOne();
    if (!dueno)
      throw new NotFoundException('El negocio no tiene dueño activo.');
    return dueno;
  }

  private consultaDuenos() {
    return this.usuarios
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.persona', 'p')
      .innerJoin('u.rol', 'r')
      .where('r.esFijo = true')
      .andWhere('r.nombre = :rol', { rol: ROL_DUENO })
      .andWhere('u.idEstado = 1');
  }

  private aDueno(u: Usuario): DuenoDto {
    return {
      idUsuario: u.idUsuario,
      usuario: u.usuario,
      nombre: u.persona ? nombreCompleto(u.persona) : '',
      activo: u.idEstado === 1,
      bloqueado: estaBloqueado(u),
      dosFactores: u.totpActivo,
    };
  }

  /** Datos de cuenta de varios negocios con tres consultas, no una por negocio. */
  private async armar(filas: Negocio[]): Promise<NegocioAdminDto[]> {
    if (filas.length === 0) return [];
    const ids = filas.map((n) => n.idNegocio);
    const duenos = new Map<number, Usuario>();
    for (const u of await this.consultaDuenos()
      .andWhere('u.idNegocio IN (:...ids)', { ids })
      .getMany()) {
      if (u.idNegocio !== null) duenos.set(u.idNegocio, u);
    }
    const usuarios = new Map<number, number>();
    for (const f of await this.dataSource.query<
      { id_negocio: number; total: number }[]
    >(
      `SELECT id_negocio, count(*)::int AS total FROM usuario
       WHERE id_negocio = ANY($1) AND id_estado = 1 GROUP BY id_negocio`,
      [ids],
    )) {
      usuarios.set(f.id_negocio, f.total);
    }
    const regimenes = new Map<number, RegimenDeNegocioDto>();
    for (const f of await this.dataSource.query<
      { id_negocio: number; codigo: string; nombre: string; desde: string }[]
    >(
      `SELECT DISTINCT ON (nr.id_negocio) nr.id_negocio, r.codigo, r.nombre,
              to_char(nr.fecha_desde, 'YYYY-MM-DD') AS desde
       FROM negocio_regimen nr
       JOIN regimen_tributario r ON r.id_regimen = nr.id_regimen
       WHERE nr.id_negocio = ANY($1) AND nr.id_estado = 1 AND nr.fecha_desde <= $2
       ORDER BY nr.id_negocio, nr.fecha_desde DESC`,
      [ids, this.reloj.hoy()],
    )) {
      regimenes.set(f.id_negocio, {
        codigo: f.codigo,
        nombre: f.nombre,
        desde: f.desde,
      });
    }
    return filas.map((n) => {
      const dueno = duenos.get(n.idNegocio);
      return {
        idNegocio: n.idNegocio,
        nombre: n.nombre,
        nit: n.nit,
        estado: n.estado,
        fechaRegistro: n.fechaRegistro,
        fechaInicio: n.fechaInicio,
        metodoValuacion: n.metodoValuacion,
        regimen: regimenes.get(n.idNegocio) ?? null,
        usuariosActivos: usuarios.get(n.idNegocio) ?? 0,
        dueno: dueno ? this.aDueno(dueno) : null,
      };
    });
  }
}
