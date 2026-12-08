import { ETIQUETAS_EVENTOS, etiquetaDeEvento } from './etiquetas-eventos';

describe('etiquetas de los eventos', () => {
  it('ninguna etiqueta está vacía ni repetida', () => {
    const etiquetas = Object.values(ETIQUETAS_EVENTOS);
    expect(etiquetas.length).toBeGreaterThan(0);
    for (const e of etiquetas) expect(e.trim().length).toBeGreaterThan(0);
    expect(new Set(etiquetas).size).toBe(etiquetas.length);
  });

  it('un código con etiqueta se muestra en español', () => {
    expect(etiquetaDeEvento('CAMBIO_PERMISOS')).toBe('Cambio de permisos');
    expect(etiquetaDeEvento('LOGIN_2FA_PENDIENTE')).toBe(
      'Verificación en dos pasos pendiente',
    );
  });

  it('un evento nuevo sin etiqueta se muestra con su código, no roto', () => {
    expect(etiquetaDeEvento('EVENTO_NUEVO_DEL_BACKEND')).toBe(
      'EVENTO_NUEVO_DEL_BACKEND',
    );
  });

  it('cada clave del diccionario es un código en mayúsculas', () => {
    for (const codigo of Object.keys(ETIQUETAS_EVENTOS)) {
      expect(codigo).toMatch(/^[A-Z0-9_]+$/);
    }
  });
});
