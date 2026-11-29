import { DataSource } from 'typeorm';
import { fechaDe } from '@common/utils/date.utils';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import {
  asignarRegimenInicial,
  crearCorrelativosIniciales,
  crearPeriodoInicial,
  crearSucursalPrincipal,
} from '@plataforma/utils/negocio-inicial';
import { ROL_DUENO } from '@seguridad/permiso/constants/catalogo';
import { RolUsuario } from '@seguridad/permiso/entities/rol-usuario.entity';
import { crearRolesIniciales } from '@seguridad/permiso/utils/roles-iniciales';
import { Persona } from '@seguridad/entities/persona.entity';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { errorDeClave, hashearClave } from '@seguridad/utils/clave';

export interface DatosDuenoDev {
  usuario: string;
  clave: string;
  nombre: string;
  nombreNegocio: string;
}

export type ResultadoSeedDueno = 'creado' | 'existente';

/** Solo `NODE_ENV=development` (un valor ausente tampoco vale): el script no toca otra base. */
export function exigirDesarrollo(entorno: string | undefined): void {
  if (entorno !== 'development') {
    throw new Error(
      `seed:dueno solo corre con NODE_ENV=development (recibió «${entorno ?? ''}»).`,
    );
  }
}

/**
 * Crea un negocio como lo dejará el registro (D2: sucursal, régimen inicial, primer periodo y
 * correlativos con `negocio-inicial`, más los roles) y su dueño con `debe_cambiar_clave = true`,
 * para probar el frontend. **Idempotente**: si ya hay un usuario activo con ese login (sin
 * distinguir mayúsculas), no hace nada y no pisa su clave. Corre sin contexto de negocio: cada
 * escritura lleva el `idNegocio` explícito.
 */
export async function sembrarDuenoDev(
  dataSource: DataSource,
  datos: DatosDuenoDev,
): Promise<ResultadoSeedDueno> {
  const usuario = datos.usuario.trim();
  if (usuario === '') throw new Error('El usuario no puede estar vacío.');
  const errorClave = errorDeClave(datos.clave);
  if (errorClave) throw new Error(`Clave inválida: ${errorClave}`);

  return dataSource.transaction(async (manager) => {
    const existente = await manager
      .createQueryBuilder(Usuario, 'u')
      .where('lower(u.usuario) = lower(:usuario)', { usuario })
      .andWhere('u.idEstado = 1')
      .getCount();
    if (existente > 0) return 'existente';

    const fechaInicio = primerDiaDelMes(fechaDe(new Date()));
    const negocio = await manager.save(
      manager.create(Negocio, {
        nombre: datos.nombreNegocio,
        metodoValuacion: 'PPP',
        fechaInicio,
      }),
    );
    const { idNegocio } = negocio;
    await crearSucursalPrincipal(manager, idNegocio);
    await asignarRegimenInicial(manager, idNegocio, 'GENERAL', fechaInicio);
    await crearPeriodoInicial(manager, idNegocio, fechaInicio);
    await crearCorrelativosIniciales(manager, idNegocio);
    await crearRolesIniciales(manager, idNegocio);

    const rol = await manager.findOneByOrFail(RolUsuario, {
      idNegocio,
      nombre: ROL_DUENO,
    });
    const persona = await manager.save(
      manager.create(Persona, {
        idNegocio,
        tipo: 'NATURAL',
        nombre: datos.nombre,
        paterno: null,
        materno: null,
        tipoDocumento: null,
        documento: null,
        correo: null,
        telefono: null,
      }),
    );
    await manager.save(
      manager.create(Usuario, {
        idNegocio,
        usuario,
        clave: await hashearClave(datos.clave),
        idPersona: persona.idPersona,
        idRolUsuario: rol.idRolUsuario,
        debeCambiarClave: true,
      }),
    );
    return 'creado';
  });
}
