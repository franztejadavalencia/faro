import { EntityManager } from 'typeorm';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Usuario } from '../entities/usuario.entity';
import { nombreCompleto } from './nombre-completo';

/** Quién anuló un documento, para mostrarlo. */
export interface UsuarioAnulacion {
  idUsuario: number;
  nombre: string;
}

/**
 * El usuario que anuló cada registro, en **una** consulta (`usuario JOIN persona WHERE id_usuario
 * IN (…)`) con el negocio del contexto (D8; el `conUsuarioAnulacion` de SIAP-Dev, que devolvía el
 * login, no se portó en B2 porque `common/` no conoce `Usuario`). El nombre es `nombreCompleto` de
 * su persona, como en la bitácora. Devuelve un mapa por `id_usuario`.
 */
export async function conUsuarioAnulacion(
  negocios: NegocioRepositoryFactory,
  registros: readonly { usuarioAnulacion: number | null }[],
  manager?: EntityManager,
): Promise<Map<number, UsuarioAnulacion>> {
  const ids = [
    ...new Set(
      registros
        .map((r) => r.usuarioAnulacion)
        .filter((id): id is number => id !== null),
    ),
  ];
  if (ids.length === 0) return new Map();
  const usuarios = await negocios
    .para(Usuario, manager)
    .createQueryBuilder('u')
    .innerJoinAndSelect('u.persona', 'p')
    .andWhere('u.idUsuario IN (:...ids)', { ids })
    .getMany();
  return new Map(
    usuarios.map((u) => [
      u.idUsuario,
      { idUsuario: u.idUsuario, nombre: nombreCompleto(u.persona!) },
    ]),
  );
}
