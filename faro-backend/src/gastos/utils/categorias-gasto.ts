import {
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import {
  CATEGORIAS_GASTO_INICIALES,
  CODIGOS_SISTEMA,
} from '@contabilidad/constants/plan-cuentas.constants';
import { Cuenta } from '@contabilidad/entities/cuenta.entity';
import { CategoriaGasto } from '../entities/categoria-gasto.entity';

/** Las subcuentas son `5.2.1.NN`: dos dígitos, así que hay 99 como máximo. */
export const MAX_CATEGORIAS_GASTO = 99;

/** Siguiente número `NN` bajo `codigoPadre`, dado los códigos de las subcuentas que ya hay. */
export function siguienteNumeroSubcuenta(
  codigoPadre: string,
  codigosHijas: readonly string[],
): number {
  const prefijo = `${codigoPadre}.`;
  const usados = codigosHijas
    .filter((c) => c.startsWith(prefijo))
    .map((c) => Number(c.slice(prefijo.length)))
    .filter((n) => Number.isInteger(n));
  return usados.length === 0 ? 1 : Math.max(...usados) + 1;
}

/**
 * Crea una categoría de gasto y, **en la misma transacción**, su subcuenta `5.2.1.NN` (decisión
 * 40): el siguiente número bajo la agrupadora, tomada con `FOR UPDATE` para que dos altas
 * simultáneas no repitan el número. Recibe el `idNegocio` y escribe con `save()`: sirve al
 * registro (sin contexto) y al endpoint.
 */
export async function crearCategoriaGasto(
  manager: EntityManager,
  idNegocio: number,
  nombre: string,
): Promise<CategoriaGasto> {
  const cuentas = manager.getRepository(Cuenta);
  const padre = await cuentas.findOne({
    where: { idNegocio, codigoSistema: CODIGOS_SISTEMA.GASTOS_OPERACION },
    lock: { mode: 'pessimistic_write' },
  });
  if (!padre) {
    throw new InternalServerErrorException(
      'El negocio no tiene la cuenta agrupadora de gastos de operación.',
    );
  }
  const nombreLimpio = nombre.trim();
  const repetida = await manager
    .getRepository(CategoriaGasto)
    .createQueryBuilder('c')
    .where('c.idNegocio = :idNegocio', { idNegocio })
    .andWhere('c.idEstado = 1')
    .andWhere('lower(c.nombre) = lower(:nombre)', { nombre: nombreLimpio })
    .getExists();
  if (repetida) {
    throw new ConflictException(
      'Ya existe una categoría de gasto con ese nombre.',
    );
  }

  const hijas = await cuentas.find({
    where: { idNegocio, idCuentaPadre: padre.idCuenta },
    select: { codigo: true },
  });
  const numero = siguienteNumeroSubcuenta(
    padre.codigo,
    hijas.map((h) => h.codigo),
  );
  if (numero > MAX_CATEGORIAS_GASTO) {
    throw new ConflictException(
      `No se pueden crear más categorías de gasto (máximo ${MAX_CATEGORIAS_GASTO}).`,
    );
  }

  const subcuenta = await cuentas.save(
    cuentas.create({
      idNegocio,
      codigo: `${padre.codigo}.${String(numero).padStart(2, '0')}`,
      nombre: nombreLimpio,
      tipo: 'GASTO',
      naturaleza: 'DEUDORA',
      usaAuxiliarProducto: false,
      codigoSistema: null,
      idCuentaPadre: padre.idCuenta,
    }),
  );
  const categorias = manager.getRepository(CategoriaGasto);
  return categorias.save(
    categorias.create({
      idNegocio,
      nombre: nombreLimpio,
      idCuenta: subcuenta.idCuenta,
    }),
  );
}

/** Las cinco categorías de spec §5.8, en orden (cada una con su subcuenta). */
export async function crearCategoriasGastoIniciales(
  manager: EntityManager,
  idNegocio: number,
): Promise<CategoriaGasto[]> {
  const creadas: CategoriaGasto[] = [];
  for (const nombre of CATEGORIAS_GASTO_INICIALES) {
    creadas.push(await crearCategoriaGasto(manager, idNegocio, nombre));
  }
  return creadas;
}
