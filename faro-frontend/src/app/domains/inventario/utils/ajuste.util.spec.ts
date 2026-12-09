import {
  esCostoValido,
  hoyEnNegocio,
  mensajeDeProducto,
  nombreDeTipoAjuste,
  usoDelCosto,
} from './ajuste.util';

describe('ajuste.util', () => {
  it('valida el costo con hasta 4 decimales, con coma o punto', () => {
    expect(esCostoValido('3.3333')).toBeTrue();
    expect(esCostoValido('3,5')).toBeTrue();
    expect(esCostoValido(' 10 ')).toBeTrue();
    expect(esCostoValido('3.33333')).toBeFalse();
    expect(esCostoValido('-1')).toBeFalse();
    expect(esCostoValido('')).toBeFalse();
  });

  it('nombra el tipo en español', () => {
    expect(nombreDeTipoAjuste('CONTEO')).toBe('Conteo físico');
    expect(nombreDeTipoAjuste('INICIAL')).toBe('Inventario inicial');
  });

  it('el costo es obligatorio en el inicial, opcional en entradas y no va en salidas', () => {
    expect(usoDelCosto('INICIAL')).toBe('obligatorio');
    expect(usoDelCosto('SOBRANTE')).toBe('opcional');
    expect(usoDelCosto('CONTEO')).toBe('opcional');
    expect(usoDelCosto('MERMA')).toBe('ninguno');
    expect(usoDelCosto('ROTURA')).toBe('ninguno');
    expect(usoDelCosto('VENCIMIENTO')).toBe('ninguno');
  });

  it('encuentra el mensaje que nombra al producto', () => {
    const mensajes = [
      'Ya están en un inventario inicial vigente: «Leche», «Pan». Anule ese ajuste.',
    ];
    expect(mensajeDeProducto(mensajes, 'Leche')).toBe(mensajes[0]);
    expect(mensajeDeProducto(mensajes, 'Pan')).toBe(mensajes[0]);
    expect(mensajeDeProducto(mensajes, 'Queso')).toBeNull();
    expect(mensajeDeProducto(mensajes, 'Lech')).toBeNull();
  });
});

describe('hoyEnNegocio', () => {
  it('toma el día de La Paz (UTC-4), no el del equipo', () => {
    // 01:30 UTC del 9 es todavía el 8 en La Paz.
    expect(hoyEnNegocio(new Date('2026-12-09T01:30:00Z'))).toBe('2026-12-08');
    expect(hoyEnNegocio(new Date('2026-12-09T05:00:00Z'))).toBe('2026-12-09');
  });
});
