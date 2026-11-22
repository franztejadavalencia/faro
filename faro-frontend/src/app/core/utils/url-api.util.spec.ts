import { rutaEnApi } from './url-api.util';

describe('rutaEnApi', () => {
  it('da la ruta dentro de la API, sin consulta', () => {
    expect(
      rutaEnApi(
        'http://localhost:3000/api/auth/login?x=1',
        'http://localhost:3000/api',
      ),
    ).toBe('/auth/login');
    expect(rutaEnApi('/api/ventas#x', '/api')).toBe('/ventas');
    expect(rutaEnApi('/api', '/api')).toBe('/');
  });

  it('no reconoce otro origen ni un prefijo parecido', () => {
    expect(rutaEnApi('/apix/ventas', '/api')).toBeNull();
    expect(rutaEnApi('https://otro.sitio/api/ventas', '/api')).toBeNull();
  });
});
