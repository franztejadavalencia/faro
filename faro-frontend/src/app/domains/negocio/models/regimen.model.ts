/** `GET /api/regimenes-tributarios` (público desde V1a, decisión 260): espejo de `RegimenTributarioDto`. */
export type CodigoRegimen = 'GENERAL' | 'SIMPLIFICADO';

export interface RegimenTributario {
  codigo: CodigoRegimen;
  nombre: string;
  /** El régimen emite factura (General) o no (Simplificado). */
  factura: boolean;
  /** Fracción como texto de 4 decimales (`"0.1300"`): un parámetro del sistema, spec §5.1. */
  tasaIva: string;
  tasaIt: string;
}
