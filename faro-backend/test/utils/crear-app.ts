import { ModuleMetadata } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { Reloj } from '../../src/common/reloj/reloj';
import { configurarApp } from '../../src/configurar-app';
import { asegurarBaseDePrueba } from './base-de-prueba';

/**
 * Levanta la app completa, configurada igual que en `main.ts`. `extras` suma
 * módulos solo de prueba (controladores de apoyo del test); `reloj` sustituye
 * el `Reloj` de las fechas de negocio (`new RelojFijo('AAAA-MM-DD')`, decisión 61).
 */
export async function crearApp(
  extras: ModuleMetadata['imports'] = [],
  opciones: { reloj?: Reloj } = {},
): Promise<NestExpressApplication> {
  const constructor = Test.createTestingModule({
    imports: [AppModule, ...extras],
  });
  if (opciones.reloj) {
    constructor.overrideProvider(Reloj).useValue(opciones.reloj);
  }
  const modulo = await constructor.compile();
  const app = modulo.createNestApplication<NestExpressApplication>();
  configurarApp(app);
  await app.init();
  // La app arma su conexión por `ConfigService`; el globalSetup verificó `DB_NAME`
  // por su cuenta. Se comprueba la base que usa esta app, la que vacía `limpiarBase()`.
  const base = app.get(DataSource).options.database;
  try {
    asegurarBaseDePrueba(typeof base === 'string' ? base : '');
  } catch (error) {
    await app.close();
    throw error;
  }
  return app;
}
