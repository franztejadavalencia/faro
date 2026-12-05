import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearProductoDto } from './producto.dto';
import { CrearProveedorDto } from './proveedor.dto';
import { GuardarProrrateoLineasDto } from './prorrateo-linea.dto';

const errores = async <T extends object>(
  clase: new () => T,
  datos: object,
): Promise<string[]> =>
  (
    await validate(plainToInstance(clase, datos), {
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  ).map((e) => e.property);

describe('CrearProductoDto', () => {
  const valido = {
    codigo: ' A-1 ',
    nombre: 'Leche',
    idLinea: 1,
    precioVenta: '8.50',
  };

  it('acepta un producto válido y recorta el código', async () => {
    expect(await errores(CrearProductoDto, valido)).toEqual([]);
    expect(plainToInstance(CrearProductoDto, valido).codigo).toBe('A-1');
  });

  it('rechaza precio con signo o decimales de más, unidad desconocida y campos de más', async () => {
    expect(
      await errores(CrearProductoDto, { ...valido, precioVenta: '-1' }),
    ).toEqual(['precioVenta']);
    expect(
      await errores(CrearProductoDto, { ...valido, precioVenta: '1.234' }),
    ).toEqual(['precioVenta']);
    expect(
      await errores(CrearProductoDto, { ...valido, unidad: 'DOCENA' }),
    ).toEqual(['unidad']);
    expect(
      await errores(CrearProductoDto, { ...valido, idNegocio: 9 }),
    ).toEqual(['idNegocio']);
  });
});

describe('GuardarProrrateoLineasDto', () => {
  it('valida cada elemento del arreglo', async () => {
    expect(
      await errores(GuardarProrrateoLineasDto, {
        porcentajes: [{ idLinea: 1, porcentaje: '50.5' }],
      }),
    ).toEqual([]);
    expect(
      await errores(GuardarProrrateoLineasDto, {
        porcentajes: [{ idLinea: 1, porcentaje: 'mucho' }],
      }),
    ).toEqual(['porcentajes']);
    expect(await errores(GuardarProrrateoLineasDto, {})).toEqual([
      'porcentajes',
    ]);
  });
});

describe('CrearProveedorDto', () => {
  it('acepta idPersona o persona (el servicio exige exactamente una)', async () => {
    expect(await errores(CrearProveedorDto, { idPersona: 3 })).toEqual([]);
    expect(
      await errores(CrearProveedorDto, {
        persona: { tipo: 'JURIDICA', nombre: 'Empresa S.A.' },
      }),
    ).toEqual([]);
  });

  it('rechaza un tipo de persona desconocido', async () => {
    expect(
      await errores(CrearProveedorDto, {
        persona: { tipo: 'ROBOT', nombre: 'X' },
      }),
    ).toEqual(['persona']);
  });
});
