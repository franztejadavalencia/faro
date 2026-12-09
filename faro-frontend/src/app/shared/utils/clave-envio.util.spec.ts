import { nuevaClaveEnvio } from './clave-envio.util';

describe('nuevaClaveEnvio', () => {
  it('es un UUID v4 (versión 4 y variante 8, 9, a o b)', () => {
    for (let i = 0; i < 50; i++) {
      expect(nuevaClaveEnvio()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });

  it('dos llamadas dan claves distintas', () => {
    expect(nuevaClaveEnvio()).not.toBe(nuevaClaveEnvio());
  });

  it('los 16 bytes salen de getRandomValues, con la versión y la variante forzadas', () => {
    const espia = spyOn(crypto, 'getRandomValues').and.callFake(((
      bytes: Uint8Array,
    ) => {
      bytes.fill(0xff);
      return bytes;
    }) as typeof crypto.getRandomValues);
    expect(nuevaClaveEnvio()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(espia).toHaveBeenCalledTimes(1);
    expect((espia.calls.mostRecent().args[0] as Uint8Array).length).toBe(16);
  });

  it('no usa crypto.randomUUID (no existe fuera de HTTPS)', () => {
    const espia = spyOn(crypto, 'randomUUID').and.callThrough();
    nuevaClaveEnvio();
    expect(espia).not.toHaveBeenCalled();
  });
});
