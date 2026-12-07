import {
  adminDemo,
  BASE_DEMO,
  claveDemo,
  exigirEntornoDemo,
} from './entorno-demo';

describe('guardas del seed de demostración', () => {
  it('solo NODE_ENV=development y la base faro_dev', () => {
    expect(() => exigirEntornoDemo('development', BASE_DEMO)).not.toThrow();
    for (const entorno of ['production', 'test', '', undefined]) {
      expect(() => exigirEntornoDemo(entorno, BASE_DEMO)).toThrow(
        /NODE_ENV=development/,
      );
    }
    expect(() => exigirEntornoDemo('development', 'faro_test')).toThrow(
      /faro_dev/,
    );
    expect(() => exigirEntornoDemo('development', undefined)).toThrow(
      /faro_dev/,
    );
  });

  it('sin DEMO_CLAVE se niega y dice cuál falta; una clave débil tampoco sirve', () => {
    expect(() => claveDemo(undefined)).toThrow(/DEMO_CLAVE/);
    expect(() => claveDemo('')).toThrow(/DEMO_CLAVE/);
    expect(() => claveDemo('corta')).toThrow(/DEMO_CLAVE inválida/);
    expect(claveDemo('una-clave-demo')).toBe('una-clave-demo');
  });

  it('el admin sale de las ADMIN_* y el error nombra las que faltan', () => {
    expect(
      adminDemo({
        ADMIN_USUARIO: 'admin',
        ADMIN_CLAVE: 'x'.repeat(10),
        ADMIN_NOMBRE: 'Admin',
      }),
    ).toEqual({ usuario: 'admin', clave: 'x'.repeat(10), nombre: 'Admin' });
    expect(() => adminDemo({ ADMIN_USUARIO: 'admin' })).toThrow(
      /ADMIN_CLAVE, ADMIN_NOMBRE/,
    );
  });
});
