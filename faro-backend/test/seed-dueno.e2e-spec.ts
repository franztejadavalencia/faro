import { randomBytes } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { sembrarDuenoDev } from '../src/database/seeds/dueno-dev.seed';
import { Correlativo } from '../src/plataforma/entities/correlativo.entity';
import { Negocio } from '../src/plataforma/entities/negocio.entity';
import { Periodo } from '../src/plataforma/entities/periodo.entity';
import { Sucursal } from '../src/plataforma/entities/sucursal.entity';
import { Usuario } from '../src/seguridad/entities/usuario.entity';
import { crearApp } from './utils/crear-app';
import { limpiarBase } from './utils/limpiar-base';

/** `seed:dueno` (F4, A1): el negocio de desarrollo y su dueño con clave temporal. */
describe('Seed del dueño de desarrollo (e2e)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    app = await crearApp();
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    await limpiarBase(dataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  const datos = () => ({
    usuario: 'dueno',
    clave: randomBytes(12).toString('hex'),
    nombre: 'Dueño de desarrollo',
    nombreNegocio: 'Negocio de desarrollo',
  });

  it('crea el negocio completo y un dueño que debe cambiar la clave', async () => {
    const d = datos();
    expect(await sembrarDuenoDev(dataSource, d)).toBe('creado');

    const negocio = await dataSource.getRepository(Negocio).findOneByOrFail({
      nombre: d.nombreNegocio,
    });
    const { idNegocio } = negocio;
    expect(
      await dataSource.getRepository(Sucursal).countBy({ idNegocio }),
    ).toBe(1);
    expect(await dataSource.getRepository(Periodo).countBy({ idNegocio })).toBe(
      1,
    );
    expect(
      await dataSource.getRepository(Correlativo).countBy({ idNegocio }),
    ).toBeGreaterThan(0);

    const usuario = await dataSource
      .getRepository(Usuario)
      .createQueryBuilder('u')
      .addSelect('u.clave')
      .where('u.usuario = :usuario', { usuario: 'dueno' })
      .getOneOrFail();
    expect(usuario.idNegocio).toBe(idNegocio);
    expect(usuario.debeCambiarClave).toBe(true);
    expect(await bcrypt.compare(d.clave, usuario.clave)).toBe(true);
  });

  it('es idempotente: no duplica ni pisa la clave', async () => {
    const d = datos();
    await sembrarDuenoDev(dataSource, d);
    const otra = {
      ...d,
      usuario: 'DUENO',
      clave: randomBytes(12).toString('hex'),
    };
    expect(await sembrarDuenoDev(dataSource, otra)).toBe('existente');

    expect(await dataSource.getRepository(Negocio).count()).toBe(1);
    expect(await dataSource.getRepository(Usuario).count()).toBe(1);
    const usuario = await dataSource
      .getRepository(Usuario)
      .createQueryBuilder('u')
      .addSelect('u.clave')
      .getOneOrFail();
    expect(await bcrypt.compare(d.clave, usuario.clave)).toBe(true);
  });
});
