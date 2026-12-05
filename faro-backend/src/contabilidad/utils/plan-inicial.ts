import { EntityManager } from 'typeorm';
import {
  naturalezaDe,
  PLAN_DE_CUENTAS_INICIAL,
} from '../constants/plan-cuentas.constants';
import { Cuenta } from '../entities/cuenta.entity';

/**
 * Plan de cuentas de un negocio nuevo (spec §5.8). Lo llama `POST /api/registro` dentro de su
 * transacción y **sin contexto de negocio**: recibe el `idNegocio` y escribe con `save()`, que
 * deja `AuditoriaSubscriber` respetar el de la entidad (igual que `crearRolesIniciales`).
 */
export async function crearPlanDeCuentasInicial(
  manager: EntityManager,
  idNegocio: number,
): Promise<Cuenta[]> {
  const repo = manager.getRepository(Cuenta);
  return repo.save(
    PLAN_DE_CUENTAS_INICIAL.map((c) =>
      repo.create({
        idNegocio,
        codigo: c.codigo,
        nombre: c.nombre,
        tipo: c.tipo,
        naturaleza: naturalezaDe(c.tipo),
        usaAuxiliarProducto: c.usaAuxiliarProducto,
        codigoSistema: c.codigoSistema,
        idCuentaPadre: null,
      }),
    ),
  );
}
