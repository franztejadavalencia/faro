import {
  DuenoNegocio,
  NegocioAdmin,
} from '../app/domains/plataforma/models/plataforma.model';

export function negocioDePrueba(
  cambios: Partial<NegocioAdmin> = {},
  dueno: Partial<DuenoNegocio> = {},
): NegocioAdmin {
  return {
    idNegocio: 1,
    nombre: 'Tienda Demo',
    nit: '123456',
    estado: 'ACTIVO',
    fechaRegistro: '2026-06-01T14:00:00.000Z',
    fechaInicio: '2026-06-01',
    metodoValuacion: 'PPP',
    regimen: { codigo: 'GENERAL', nombre: 'General', desde: '2026-06-01' },
    usuariosActivos: 2,
    dueno: {
      idUsuario: 9,
      usuario: 'demo',
      nombre: 'Dueña Demo',
      activo: true,
      bloqueado: false,
      dosFactores: false,
      ...dueno,
    },
    ...cambios,
  };
}
