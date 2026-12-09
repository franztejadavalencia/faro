import { MesDelCierre } from '../../cierre/models/cierre.model';
import {
  mesesParaCambiarRegimen,
  ultimoMesCerrado,
} from './meses-regimen.util';

// 15 de diciembre de 2026 al mediodía en La Paz.
const AHORA = new Date('2026-12-15T16:00:00Z');
const mes = (m: string, estado: MesDelCierre['estado']): MesDelCierre => ({
  mes: m,
  estado,
  fechaCierre: null,
  usuarioCierre: null,
  fechaReapertura: null,
  usuarioReapertura: null,
  motivoReapertura: null,
  cerrable: false,
  reabrible: false,
});
const valores = (r: Parameters<typeof mesesParaCambiarRegimen>[0]) =>
  mesesParaCambiarRegimen(r).map((o) => o.valor);

describe('meses-regimen.util', () => {
  it('el último cerrado es el mayor de los CERRADO; sin cerrados, null', () => {
    expect(
      ultimoMesCerrado([
        mes('2026-09', 'CERRADO'),
        mes('2026-10', 'CERRADO'),
        mes('2026-11', 'ABIERTO'),
      ]),
    ).toBe('2026-10');
    expect(ultimoMesCerrado([mes('2026-11', 'ABIERTO')])).toBeNull();
    expect(ultimoMesCerrado([])).toBeNull();
  });

  it('con el cambio inicial de hace 3 meses y sin cierres: los meses siguientes hasta el actual, el actual primero', () => {
    expect(
      valores({
        ultimaFechaDesde: '2026-09-01',
        ultimoCerrado: null,
        ahora: AHORA,
      }),
    ).toEqual(['2026-12-01', '2026-11-01', '2026-10-01']);
  });

  it('el último cerrado sube el piso: no se ofrece el cerrado ni los anteriores', () => {
    expect(
      valores({
        ultimaFechaDesde: '2026-06-01',
        ultimoCerrado: '2026-11',
        ahora: AHORA,
      }),
    ).toEqual(['2026-12-01']);
  });

  it('si el último cambio es el mes en curso no hay meses que ofrecer', () => {
    expect(
      valores({
        ultimaFechaDesde: '2026-12-01',
        ultimoCerrado: null,
        ahora: AHORA,
      }),
    ).toEqual([]);
  });

  it('cruza el cambio de año', () => {
    expect(
      valores({
        ultimaFechaDesde: '2026-11-01',
        ultimoCerrado: null,
        ahora: new Date('2027-02-10T16:00:00Z'),
      }),
    ).toEqual(['2027-02-01', '2027-01-01', '2026-12-01']);
  });

  it('el borde de medianoche usa La Paz: la 01:00 UTC del 1 de enero aún es diciembre allá', () => {
    expect(
      valores({
        ultimaFechaDesde: '2026-11-01',
        ultimoCerrado: null,
        ahora: new Date('2027-01-01T01:00:00Z'),
      }),
    ).toEqual(['2026-12-01']);
  });
});
