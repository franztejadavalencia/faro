import { randomBytes } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { fechaDe } from '../src/common/utils/date.utils';
import { primerDiaDelMes } from '../src/plataforma/utils/fechas-periodo';
import { limpiarBase } from './utils/limpiar-base';

/** Límite de peticiones de `POST /api/registro` por IP (D2, B3): solo esa ruta, nada global. */
describe('Registro: límite de peticiones (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  const anterior = {
    limite: process.env.REGISTRO_LIMITE,
    ventana: process.env.REGISTRO_VENTANA_SEGUNDOS,
  };

  const http = () => request(app.getHttpServer());
  const registro = (correo: string) =>
    http()
      .post('/api/registro')
      .send({
        negocio: {
          nombre: 'Tienda',
          metodoValuacion: 'PPP',
          regimen: 'GENERAL',
          fechaInicio: primerDiaDelMes(fechaDe(new Date())),
        },
        dueno: {
          nombre: 'Ana',
          correo,
          clave: randomBytes(12).toString('hex'),
        },
      });

  beforeAll(async () => {
    process.env.REGISTRO_LIMITE = '2';
    process.env.REGISTRO_VENTANA_SEGUNDOS = '3600';
    // `ConfigModule.forRoot` valida el entorno al cargar `AppModule`: la app se importa después.
    const { crearApp } = await import('./utils/crear-app');
    app = await crearApp();
    dataSource = app.get(DataSource);
    await limpiarBase(dataSource);
  });

  afterAll(async () => {
    await app.close();
    for (const [nombre, valor] of [
      ['REGISTRO_LIMITE', anterior.limite],
      ['REGISTRO_VENTANA_SEGUNDOS', anterior.ventana],
    ] as const) {
      if (valor === undefined) delete process.env[nombre];
      else process.env[nombre] = valor;
    }
  });

  it('con el límite en 2, el tercer registro desde la misma IP da 429', async () => {
    await registro('uno@correo.com').expect(201);
    await registro('dos@correo.com').expect(201);
    await registro('tres@correo.com').expect(429);
  });

  it('el límite es solo del registro: el login no lo comparte (decisión 92)', async () => {
    // Si el guard fuera global, estas 4 llamadas ya darían 429 con un límite de 2.
    for (let i = 0; i < 4; i++) {
      await http()
        .post('/api/auth/login')
        .send({ usuario: 'nadie@correo.com', clave: 'x' })
        .expect(401);
    }
  });
});
