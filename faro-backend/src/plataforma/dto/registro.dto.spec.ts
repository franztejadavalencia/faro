import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegistroDto } from './registro.dto';

describe('RegistroDto', () => {
  const valido = () => ({
    negocio: {
      nombre: 'Tienda Ana',
      metodoValuacion: 'PPP',
      regimen: 'GENERAL',
      fechaInicio: '2026-11-01',
    },
    dueno: {
      nombre: 'Ana',
      correo: 'ana@correo.com',
      clave: 'una-clave-larga',
    },
  });

  const validar = async (cuerpo: object) => {
    const dto = plainToInstance(RegistroDto, cuerpo);
    const errores = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    return { dto, errores };
  };

  it('acepta un registro completo', async () => {
    expect((await validar(valido())).errores).toEqual([]);
  });

  it('normaliza el correo: sin espacios y en minúsculas (B4)', async () => {
    const cuerpo = valido();
    cuerpo.dueno.correo = '  Ana.Perez@Correo.COM ';
    const { dto, errores } = await validar(cuerpo);
    expect(errores).toEqual([]);
    expect(dto.dueno.correo).toBe('ana.perez@correo.com');
  });

  it('rechaza un correo mal formado', async () => {
    const cuerpo = valido();
    cuerpo.dueno.correo = 'no-es-correo';
    expect((await validar(cuerpo)).errores).not.toEqual([]);
  });

  it.each([
    ['metodoValuacion', 'UEPS'],
    ['regimen', 'OTRO'],
    ['fechaInicio', '01/11/2026'],
    ['nit', '12AB5'],
  ])('rechaza %s = %s', async (campo, valor) => {
    const cuerpo = valido() as { negocio: Record<string, unknown> };
    cuerpo.negocio[campo] = valor;
    expect((await validar(cuerpo)).errores).not.toEqual([]);
  });

  it('acepta NIT de 5 a 20 dígitos y lo recorta', async () => {
    const cuerpo = valido() as { negocio: Record<string, unknown> };
    cuerpo.negocio.nit = ' 1234567 ';
    const { dto, errores } = await validar(cuerpo);
    expect(errores).toEqual([]);
    expect(dto.negocio.nit).toBe('1234567');
  });

  it('rechaza campos de más (con forbidNonWhitelisted, como en configurarApp)', async () => {
    const cuerpo = valido() as { negocio: Record<string, unknown> };
    cuerpo.negocio.idNegocio = 5;
    expect((await validar(cuerpo)).errores).not.toEqual([]);
  });

  it('exige negocio y dueño', async () => {
    expect((await validar({})).errores.map((e) => e.property).sort()).toEqual([
      'dueno',
      'negocio',
    ]);
  });
});
