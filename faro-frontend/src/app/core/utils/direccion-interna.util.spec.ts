import { direccionInterna, extrasLogin } from './direccion-interna.util';

describe('direccionInterna', () => {
  it('acepta direcciones internas, con sus parámetros', () => {
    expect(direccionInterna('/productos')).toBe('/productos');
    expect(direccionInterna('/contabilidad/mayor?cuenta=3&producto=7#x')).toBe(
      '/contabilidad/mayor?cuenta=3&producto=7#x',
    );
  });

  it('ignora lo vacío, lo externo y /login', () => {
    for (const d of [
      null,
      undefined,
      '',
      'productos',
      'https://sitio.externo/x',
      '//sitio.externo/x',
      '/\\sitio.externo',
      '/login',
      '/login?volverA=%2Fproductos',
      '/login/x',
      'javascript:alert(1)',
    ]) {
      expect(direccionInterna(d)).withContext(String(d)).toBeNull();
    }
  });

  it('no confunde /login-algo con /login', () => {
    expect(direccionInterna('/login-algo')).toBe('/login-algo');
  });

  it('extrasLogin: sin parámetro para el inicio o una dirección externa', () => {
    expect(extrasLogin('/')).toEqual({});
    expect(extrasLogin('//sitio.externo')).toEqual({});
    expect(extrasLogin('/ventas?dia=2026-11-20')).toEqual({
      queryParams: { volverA: '/ventas?dia=2026-11-20' },
    });
  });
});
