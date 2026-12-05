import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { Negocio } from '../../src/plataforma/entities/negocio.entity';
import { crearApp } from './crear-app';
import { limpiarBase } from './limpiar-base';
import {
  crearNegocioDePrueba,
  crearUsuarioDePrueba,
  UsuarioDePrueba,
} from './usuarios-de-prueba';

/** Dos negocios con su Dueño y un Empleado en A, para los e2e del catálogo (D4). */
export interface EscenarioCatalogo {
  app: NestExpressApplication;
  dataSource: DataSource;
  negocioA: Negocio;
  negocioB: Negocio;
  tokenA: string;
  tokenB: string;
  tokenEmpleadoA: string;
  http: () => ReturnType<typeof request>;
  en: (token: string) => { Authorization: string };
}

export async function prepararCatalogo(): Promise<EscenarioCatalogo> {
  const app = await crearApp();
  const dataSource = app.get(DataSource);
  await limpiarBase(dataSource);
  const http = () => request(app.getHttpServer());
  const tokenDe = async (u: UsuarioDePrueba): Promise<string> =>
    (
      await http()
        .post('/api/auth/login')
        .send({ usuario: u.usuario, clave: u.clave })
        .expect(200)
    ).body.token as string;
  const negocioA = await crearNegocioDePrueba(dataSource, 'Tienda A');
  const negocioB = await crearNegocioDePrueba(dataSource, 'Tienda B');
  return {
    app,
    dataSource,
    negocioA,
    negocioB,
    tokenA: await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: negocioA }),
    ),
    tokenB: await tokenDe(
      await crearUsuarioDePrueba(dataSource, { negocio: negocioB }),
    ),
    tokenEmpleadoA: await tokenDe(
      await crearUsuarioDePrueba(dataSource, {
        negocio: negocioA,
        rol: 'EMPLEADO',
      }),
    ),
    http,
    en: (token) => ({ Authorization: `Bearer ${token}` }),
  };
}
