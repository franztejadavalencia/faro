import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ActualizarNegocioDto } from './negocio.dto';

/**
 * El método de valuación (decisión 8) y la fecha de inicio (decisión 59) son
 * fijos: ningún DTO de entrada los acepta. Con `forbidNonWhitelisted` (como en
 * `configurarApp`) enviarlos es un error.
 */
describe('ActualizarNegocioDto', () => {
  const errores = async (cuerpo: object) => {
    const dto = plainToInstance(ActualizarNegocioDto, cuerpo);
    const resultado = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    return resultado.map((e) => e.property);
  };

  it.each(['metodoValuacion', 'fechaInicio'])('rechaza %s', async (campo) => {
    expect(await errores({ [campo]: 'PEPS' })).toEqual([campo]);
  });

  it('acepta nombre, NIT y criterio', async () => {
    expect(
      await errores({
        nombre: ' Tienda ',
        nit: '1234567',
        criterioProrrateo: 'UNIDADES',
      }),
    ).toEqual([]);
  });

  it('acepta nit null (lo borra) y rechaza uno con letras', async () => {
    expect(await errores({ nit: null })).toEqual([]);
    expect(await errores({ nit: '12AB5' })).toEqual(['nit']);
  });

  it('rechaza un criterio desconocido', async () => {
    expect(await errores({ criterioProrrateo: 'ABC' })).toEqual([
      'criterioProrrateo',
    ]);
  });
});
