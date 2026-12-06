import { BadRequestException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Negocio } from '@plataforma/entities/negocio.entity';
import { errorDeMes, rangoDelMes } from '../utils/mes-contable';

/**
 * El mes de una consulta contable (D12): `mes` o el de hoy; 400 si es futuro o anterior al mes de
 * `fecha_inicio` del negocio.
 */
export async function resolverMes(
  ejecutor: DataSource | EntityManager,
  idNegocio: number,
  hoy: string,
  mes: string | undefined,
): Promise<{ mes: string; desde: string; hasta: string }> {
  const elegido = mes ?? hoy.slice(0, 7);
  const negocio = await ejecutor
    .getRepository(Negocio)
    .findOneByOrFail({ idNegocio });
  const error = errorDeMes(elegido, negocio.fechaInicio, hoy);
  if (error) throw new BadRequestException(error);
  return { mes: elegido, ...rangoDelMes(elegido) };
}

/** Los `LEFT JOIN` del documento de un asiento `a`, para mostrar su número. */
export const JOIN_DOCUMENTO = `
  LEFT JOIN compra doc_c ON doc_c.id_compra = a.id_compra
  LEFT JOIN venta doc_v ON doc_v.id_venta = a.id_venta
  LEFT JOIN gasto doc_g ON doc_g.id_gasto = a.id_gasto
  LEFT JOIN ajuste_inventario doc_a ON doc_a.id_ajuste_inventario = a.id_ajuste_inventario`;

/** Las columnas del documento que `documentoDe` lee. */
export const COLUMNAS_DOCUMENTO = `
  a.id_compra, doc_c.numero AS numero_compra,
  a.id_venta, doc_v.numero AS numero_venta,
  a.id_gasto, doc_g.numero AS numero_gasto,
  a.id_ajuste_inventario, doc_a.numero AS numero_ajuste`;

export interface FilaConDocumento {
  id_compra: number | null;
  numero_compra: number | null;
  id_venta: number | null;
  numero_venta: number | null;
  id_gasto: number | null;
  numero_gasto: number | null;
  id_ajuste_inventario: number | null;
  numero_ajuste: number | null;
}

export function documentoDe(fila: FilaConDocumento): {
  tipo: 'COMPRA' | 'VENTA' | 'GASTO' | 'AJUSTE_INVENTARIO';
  id: number;
  numero: number;
} | null {
  if (fila.id_compra !== null) {
    return { tipo: 'COMPRA', id: fila.id_compra, numero: fila.numero_compra! };
  }
  if (fila.id_venta !== null) {
    return { tipo: 'VENTA', id: fila.id_venta, numero: fila.numero_venta! };
  }
  if (fila.id_gasto !== null) {
    return { tipo: 'GASTO', id: fila.id_gasto, numero: fila.numero_gasto! };
  }
  if (fila.id_ajuste_inventario !== null) {
    return {
      tipo: 'AJUSTE_INVENTARIO',
      id: fila.id_ajuste_inventario,
      numero: fila.numero_ajuste!,
    };
  }
  return null;
}

/**
 * Una consulta de varias sentencias que ve **una sola foto** de la base (revisión de D12, D13):
 * `REPEATABLE READ` de solo lectura. Así la vista del cuadre, el diario y el mayor no muestran un
 * «no cuadra» pasajero si alguien registra un documento mientras se consulta. Toda lectura de `fn`
 * va con el `manager` que recibe: una con el `dataSource` quedaría fuera de la foto.
 */
export function enLecturaConsistente<T>(
  dataSource: DataSource,
  fn: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  return dataSource.transaction('REPEATABLE READ', async (manager) => {
    await manager.query('SET TRANSACTION READ ONLY');
    return fn(manager);
  });
}
