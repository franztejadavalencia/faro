import { QueryFailedError } from 'typeorm';
import { comoRepetido, esRepetido, esViolacionDe } from './envio-repetido.util';

describe('envío con clave (decisión 119)', () => {
  it('la marca se lee y no viaja en el JSON', () => {
    const venta = comoRepetido({ idVenta: 7, numero: 3 });
    expect(esRepetido(venta)).toBe(true);
    expect(Object.keys(venta)).toEqual(['idVenta', 'numero']);
    expect(JSON.parse(JSON.stringify(venta))).toEqual({
      idVenta: 7,
      numero: 3,
    });
  });

  it('sin marca, o algo que no es objeto, no es repetido', () => {
    expect(esRepetido({ idVenta: 1 })).toBe(false);
    expect(esRepetido(null)).toBe(false);
    expect(esRepetido(undefined)).toBe(false);
    expect(esRepetido('repetido')).toBe(false);
    // Una copia (como la de `OmitirSinVerCostos`) pierde la marca.
    expect(esRepetido({ ...comoRepetido({ a: 1 }) })).toBe(false);
  });

  it('esViolacionDe: solo el 23505 de esa restricción', () => {
    const error = (code: string, constraint?: string) =>
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('x'), {
          code,
          constraint,
        }),
      );
    expect(
      esViolacionDe(
        error('23505', 'uq_venta_clave_envio'),
        'uq_venta_clave_envio',
      ),
    ).toBe(true);
    expect(
      esViolacionDe(error('23505', 'uq_venta_numero'), 'uq_venta_clave_envio'),
    ).toBe(false);
    expect(
      esViolacionDe(
        error('23503', 'uq_venta_clave_envio'),
        'uq_venta_clave_envio',
      ),
    ).toBe(false);
    expect(esViolacionDe(new Error('x'), 'uq_venta_clave_envio')).toBe(false);
    expect(esViolacionDe(null, 'uq_venta_clave_envio')).toBe(false);
  });
});
