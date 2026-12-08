import { bytesDeClave, errorDeClave } from './clave.util';

describe('errorDeClave (misma regla que el backend)', () => {
  it('menos de 8 caracteres no sirve', () => {
    expect(errorDeClave('corta')).toContain('al menos 8');
  });

  it('8 caracteres sirven', () => {
    expect(errorDeClave('12345678')).toBeNull();
  });

  it('el máximo es de 72 bytes, no de 72 caracteres', () => {
    expect(errorDeClave('a'.repeat(72))).toBeNull();
    expect(errorDeClave('a'.repeat(73))).toContain('72 bytes');
    // «ñ» pesa 2 bytes: 37 son 74 bytes.
    expect(errorDeClave('ñ'.repeat(37))).toContain('72 bytes');
    expect(errorDeClave('ñ'.repeat(36))).toBeNull();
  });

  it('cuenta los bytes en UTF-8', () => {
    expect(bytesDeClave('abc')).toBe(3);
    expect(bytesDeClave('ñ')).toBe(2);
  });
});
