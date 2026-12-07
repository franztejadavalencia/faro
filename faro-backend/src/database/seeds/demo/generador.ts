/**
 * Generador pseudoaleatorio **determinista** de la demostración (D17, decisión 60): mulberry32
 * con semilla fija. Nunca `Math.random()` ni la hora en un dato: con el mismo `hoy`, los mismos
 * documentos.
 */
export interface Generador {
  /** Un decimal en [0, 1). */
  siguiente(): number;
  /** Un entero en [min, max], ambos incluidos. */
  entero(min: number, max: number): number;
  /** Un UUID v4 con forma válida, derivado de la semilla (para `claveEnvio`). */
  uuid(): string;
}

export function crearGenerador(semilla: number): Generador {
  let estado = semilla >>> 0;
  const siguiente = (): number => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entero = (min: number, max: number): number =>
    min + Math.floor(siguiente() * (max - min + 1));
  const uuid = (): string => {
    const bytes = Array.from({ length: 16 }, () => entero(0, 255));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
  return { siguiente, entero, uuid };
}

/** Semilla de la demostración: fija, para que la demo se reproduzca. */
export const SEMILLA_DEMO = 20260607;
