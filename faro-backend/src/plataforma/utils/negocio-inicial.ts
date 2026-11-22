import { EntityManager } from 'typeorm';
import {
  CodigoRegimen,
  NOMBRE_SUCURSAL_PRINCIPAL,
  TIPOS_CORRELATIVO,
} from '../constants/plataforma.constants';
import { Correlativo } from '../entities/correlativo.entity';
import { NegocioRegimen } from '../entities/negocio-regimen.entity';
import { Periodo } from '../entities/periodo.entity';
import { RegimenTributario } from '../entities/regimen-tributario.entity';
import { Sucursal } from '../entities/sucursal.entity';
import { mesDe } from './fechas-periodo';

/**
 * Lo que el registro (D2) crea para un negocio nuevo, dentro de su
 * transacción y **sin contexto de negocio** (ruta pública): por eso reciben el
 * `idNegocio` y escriben con `save()`, que deja `AuditoriaSubscriber` respetar
 * el de la entidad. Como `crearRolesIniciales` de `seguridad/permiso`.
 */

export async function crearSucursalPrincipal(
  manager: EntityManager,
  idNegocio: number,
  nombre = NOMBRE_SUCURSAL_PRINCIPAL,
): Promise<Sucursal> {
  const repo = manager.getRepository(Sucursal);
  return repo.save(
    repo.create({ idNegocio, nombre, direccion: null, esPrincipal: true }),
  );
}

/** Régimen inicial desde `fecha_inicio` (decisión 59). */
export async function asignarRegimenInicial(
  manager: EntityManager,
  idNegocio: number,
  codigo: CodigoRegimen,
  fechaDesde: string,
): Promise<NegocioRegimen> {
  const regimen = await manager
    .getRepository(RegimenTributario)
    .findOneByOrFail({ codigo, idEstado: 1 });
  const repo = manager.getRepository(NegocioRegimen);
  return repo.save(
    repo.create({ idNegocio, idRegimen: regimen.idRegimen, fechaDesde }),
  );
}

/** Primer periodo: el del mes de `fecha_inicio`, abierto (decisiones 39 y 59). */
export async function crearPeriodoInicial(
  manager: EntityManager,
  idNegocio: number,
  fechaInicio: string,
): Promise<Periodo> {
  const repo = manager.getRepository(Periodo);
  return repo.save(
    repo.create({ idNegocio, ...mesDe(fechaInicio), estado: 'ABIERTO' }),
  );
}

/** Los cinco correlativos en 0, para que el registro deje todo a la vista. */
export async function crearCorrelativosIniciales(
  manager: EntityManager,
  idNegocio: number,
): Promise<void> {
  const repo = manager.getRepository(Correlativo);
  await repo.save(
    TIPOS_CORRELATIVO.map((tipoDocumento) =>
      repo.create({ idNegocio, tipoDocumento, ultimoNumero: 0 }),
    ),
  );
}
