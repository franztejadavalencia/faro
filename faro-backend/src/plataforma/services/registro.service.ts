import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { getPgErrorCode } from '@common/utils/error-message';
import { crearPlanDeCuentasInicial } from '@contabilidad/utils/plan-inicial';
import { crearCategoriasGastoIniciales } from '@gastos/utils/categorias-gasto';
import {
  EVENTOS_BITACORA,
  MAX_USUARIO_EN_BITACORA,
  MOTIVOS_REGISTRO_RECHAZADO,
} from '@seguridad/constants/eventos-bitacora';
import { Persona } from '@seguridad/entities/persona.entity';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { ROL_DUENO } from '@seguridad/permiso/constants/catalogo';
import { RolUsuario } from '@seguridad/permiso/entities/rol-usuario.entity';
import { crearRolesIniciales } from '@seguridad/permiso/utils/roles-iniciales';
import { BitacoraService } from '@seguridad/services/bitacora.service';
import { hashearClave } from '@seguridad/utils/clave';
import {
  CodigoRegimen,
  MetodoValuacion,
} from '../constants/plataforma.constants';
import { RegistroRespuestaDto } from '../dto/registro.dto';
import { Negocio } from '../entities/negocio.entity';
import { errorDeFechaInicio } from '../utils/fechas-periodo';
import {
  asignarRegimenInicial,
  crearCorrelativosIniciales,
  crearPeriodoInicial,
  crearSucursalPrincipal,
} from '../utils/negocio-inicial';

/** Un solo mensaje para todo rechazo por datos ya usados: no dice si el correo existe (B1). */
export const MENSAJE_REGISTRO_RECHAZADO =
  'No se pudo completar el registro con esos datos.';

/**
 * Datos ya validados del registro. El DTO y la validación del correo son del controlador; el
 * seed de desarrollo llama a este servicio con su login `dueno` (B7).
 */
export interface DatosRegistro {
  negocio: {
    nombre: string;
    nit?: string | null;
    metodoValuacion: MetodoValuacion;
    regimen: CodigoRegimen;
    /** Día 1 de un mes entre 12 meses atrás y el actual. */
    fechaInicio: string;
  };
  dueno: {
    nombre: string;
    paterno?: string | null;
    materno?: string | null;
    /** Login del dueño, ya normalizado (sin espacios y en minúsculas). */
    usuario: string;
    correo?: string | null;
    clave: string;
  };
}

export interface OpcionesRegistro {
  /** `false` en el registro público (el dueño eligió su clave); `true` en el seed de desarrollo. */
  debeCambiarClave: boolean;
}

const UQ_USUARIO_LOGIN = 'uq_usuario_login';

function esLoginRepetido(error: unknown): boolean {
  if (getPgErrorCode(error) !== '23505') return false;
  const driver = (error as { driverError?: { constraint?: string } })
    .driverError;
  return driver?.constraint === UQ_USUARIO_LOGIN;
}

/**
 * Registro del dueño y su negocio (spec §4.1, decisiones 39 y 59) en **una sola transacción**:
 * negocio, sucursal principal, régimen inicial, plan de cuentas, categorías de gasto, roles,
 * persona, usuario del dueño, correlativos y primer periodo. Corre sin sesión ni contexto de
 * negocio: cada función recibe el `idNegocio` y escribe con `save()`.
 */
@Injectable()
export class RegistroService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly reloj: Reloj,
    private readonly bitacora: BitacoraService,
  ) {}

  async registrar(
    datos: DatosRegistro,
    { debeCambiarClave }: OpcionesRegistro,
  ): Promise<RegistroRespuestaDto> {
    const errorFecha = errorDeFechaInicio(
      datos.negocio.fechaInicio,
      this.reloj.hoy(),
    );
    if (errorFecha) throw new BadRequestException(errorFecha);

    // Siempre se corre bcrypt **antes** de saber si el correo existe: si no, un correo repetido
    // responde antes y la demora delata la cuenta (B2; el login hace lo mismo con `hashFicticio`).
    const clave = await hashearClave(datos.dueno.clave);

    const usuario = datos.dueno.usuario;
    if (await this.loginTomado(usuario)) await this.rechazar(usuario);

    let idNegocio: number;
    let idUsuario: number;
    try {
      ({ idNegocio, idUsuario } = await this.dataSource.transaction((manager) =>
        this.crearTodo(manager, datos, clave, debeCambiarClave),
      ));
    } catch (error) {
      // Dos registros simultáneos con el mismo correo: gana uno y el otro choca en el índice.
      if (esLoginRepetido(error)) await this.rechazar(usuario);
      throw error;
    }

    await this.bitacora.registrarAcceso(
      EVENTOS_BITACORA.NEGOCIO_REGISTRADO,
      { idUsuario, idNegocio },
      { idNegocio },
    );
    return { idNegocio, usuario };
  }

  private async crearTodo(
    manager: EntityManager,
    { negocio: datosNegocio, dueno }: DatosRegistro,
    claveHasheada: string,
    debeCambiarClave: boolean,
  ): Promise<{ idNegocio: number; idUsuario: number }> {
    const negocios = manager.getRepository(Negocio);
    const negocio = await negocios.save(
      negocios.create({
        nombre: datosNegocio.nombre,
        nit: datosNegocio.nit ?? null,
        metodoValuacion: datosNegocio.metodoValuacion,
        fechaInicio: datosNegocio.fechaInicio,
      }),
    );
    const { idNegocio } = negocio;
    await crearSucursalPrincipal(manager, idNegocio);
    await asignarRegimenInicial(
      manager,
      idNegocio,
      datosNegocio.regimen,
      datosNegocio.fechaInicio,
    );
    await crearPlanDeCuentasInicial(manager, idNegocio);
    await crearCategoriasGastoIniciales(manager, idNegocio);
    await crearRolesIniciales(manager, idNegocio);
    await crearPeriodoInicial(manager, idNegocio, datosNegocio.fechaInicio);
    await crearCorrelativosIniciales(manager, idNegocio);

    const rol = await manager.findOneByOrFail(RolUsuario, {
      idNegocio,
      nombre: ROL_DUENO,
    });
    const persona = await manager.save(
      manager.create(Persona, {
        idNegocio,
        tipo: 'NATURAL',
        nombre: dueno.nombre,
        paterno: dueno.paterno ?? null,
        materno: dueno.materno ?? null,
        tipoDocumento: null,
        documento: null,
        correo: dueno.correo ?? null,
        telefono: null,
      }),
    );
    const creado = await manager.save(
      manager.create(Usuario, {
        idNegocio,
        usuario: dueno.usuario,
        clave: claveHasheada,
        idPersona: persona.idPersona,
        idRolUsuario: rol.idRolUsuario,
        debeCambiarClave,
      }),
    );
    return { idNegocio, idUsuario: creado.idUsuario };
  }

  private loginTomado(login: string): Promise<boolean> {
    return this.dataSource
      .getRepository(Usuario)
      .createQueryBuilder('u')
      .where('lower(u.usuario) = lower(:login)', { login })
      .andWhere('u.idEstado = 1')
      .getExists();
  }

  /** El motivo real va a la bitácora de plataforma; quien llama recibe siempre el mismo 409. */
  private async rechazar(usuario: string): Promise<never> {
    await this.bitacora.registrarAcceso(
      EVENTOS_BITACORA.REGISTRO_RECHAZADO,
      null,
      {
        motivo: MOTIVOS_REGISTRO_RECHAZADO.CORREO_EXISTENTE,
        usuario: usuario.slice(0, MAX_USUARIO_EN_BITACORA),
      },
    );
    throw new ConflictException(MENSAJE_REGISTRO_RECHAZADO);
  }
}
