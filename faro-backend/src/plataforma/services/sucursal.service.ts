import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { NegocioRepositoryFactory } from '@common/utils/negocio-repository.factory';
import { Sucursal } from '../entities/sucursal.entity';

/**
 * Sucursales. Mientras no exista la UI de sucursales (P+), los documentos van
 * a la principal y el usuario no tiene sucursal (D1, respuesta 8).
 */
@Injectable()
export class SucursalService {
  constructor(private readonly negocios: NegocioRepositoryFactory) {}

  async principal(manager?: EntityManager): Promise<Sucursal> {
    const sucursal = await this.negocios
      .para(Sucursal, manager)
      .findOneBy({ esPrincipal: true, idEstado: 1 });
    if (!sucursal) {
      throw new InternalServerErrorException(
        'El negocio no tiene sucursal principal.',
      );
    }
    return sucursal;
  }
}
