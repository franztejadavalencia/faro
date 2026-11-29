import 'reflect-metadata';
import { randomBytes } from 'crypto';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { validarEntorno } from '../../config/env.validation';
import { opcionesTypeOrm } from '../typeorm.config';
import { exigirDesarrollo, sembrarDuenoDev } from './dueno-dev.seed';

exigirDesarrollo(process.env.NODE_ENV);
// Fuera de Nest no hay ConfigModule: este script carga el mismo `.env`.
config({ path: '.env.development' });

const USUARIO = 'dueno';

/**
 * `npm run seed:dueno`: negocio de desarrollo con un dueño de clave temporal, para entrar desde el
 * frontend (el admin de plataforma exige 2FA). La clave sale al azar, se muestra una sola vez y no
 * se escribe en ningún archivo.
 */
async function main(): Promise<void> {
  const variables = validarEntorno(process.env);
  const clave = randomBytes(9).toString('base64url');
  const dataSource = new DataSource({
    ...opcionesTypeOrm(variables),
    entities: ['src/**/*.entity.ts'],
  });
  await dataSource.initialize();
  try {
    const resultado = await sembrarDuenoDev(dataSource, {
      usuario: USUARIO,
      clave,
      nombre: 'Dueño de desarrollo',
      nombreNegocio: 'Negocio de desarrollo',
    });
    console.log(
      resultado === 'creado'
        ? `Dueño «${USUARIO}» creado en ${variables.DB_NAME}.\nClave temporal (solo se muestra ahora): ${clave}`
        : `Ya existe «${USUARIO}» en ${variables.DB_NAME}: no se cambió nada ni su clave.`,
    );
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
