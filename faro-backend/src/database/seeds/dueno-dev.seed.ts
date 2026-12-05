import { DataSource } from 'typeorm';
import { Reloj } from '@common/reloj/reloj';
import { RelojSistema } from '@common/reloj/reloj-sistema';
import { RequestContextService } from '@common/services/request-context.service';
import { primerDiaDelMes } from '@plataforma/utils/fechas-periodo';
import { RegistroService } from '@plataforma/services/registro.service';
import { Bitacora } from '@seguridad/entities/bitacora.entity';
import { Usuario } from '@seguridad/entities/usuario.entity';
import { BitacoraService } from '@seguridad/services/bitacora.service';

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
 * Crea un negocio de desarrollo con el mismo `RegistroService` del registro público (D2, B7):
 * sucursal, régimen, plan de cuentas, categorías, roles, correlativos y primer periodo, más un
 * dueño con `debe_cambiar_clave = true` y el login `usuario` (no un correo). **Idempotente**: si
 * ya hay un usuario activo con ese login (sin distinguir mayúsculas), no hace nada y no pisa su
 * clave. Un `dueno` creado antes de D2 no tiene plan ni categorías: se borra a mano y se vuelve
 * a correr el seed.
 */
export async function sembrarDuenoDev(
  dataSource: DataSource,
  datos: DatosDuenoDev,
  reloj: Reloj = new RelojSistema(),
): Promise<ResultadoSeedDueno> {
  const usuario = datos.usuario.trim();
  if (usuario === '') throw new Error('El usuario no puede estar vacío.');

  const existente = await dataSource
    .getRepository(Usuario)
    .createQueryBuilder('u')
    .where('lower(u.usuario) = lower(:usuario)', { usuario })
    .andWhere('u.idEstado = 1')
    .getExists();
  if (existente) return 'existente';

  const registro = new RegistroService(
    dataSource,
    reloj,
    new BitacoraService(
      dataSource.getRepository(Bitacora),
      new RequestContextService(),
    ),
  );
  await registro.registrar(
    {
      negocio: {
        nombre: datos.nombreNegocio,
        metodoValuacion: 'PPP',
        regimen: 'GENERAL',
        fechaInicio: primerDiaDelMes(reloj.hoy()),
      },
      dueno: { nombre: datos.nombre, usuario, clave: datos.clave },
    },
    { debeCambiarClave: true },
  );
  return 'creado';
}
