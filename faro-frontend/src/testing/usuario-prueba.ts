// Datos de prueba de los specs de usuarios (excluido del build por tsconfig.app.json).
import { Usuario } from '../app/domains/usuario/models/usuario.model';

export function usuarioDePrueba(cambios: Partial<Usuario> = {}): Usuario {
  return {
    idUsuario: 2,
    usuario: 'rosa@tienda.com',
    nombre: 'Rosa Quispe',
    activo: true,
    bloqueado: false,
    debeCambiarClave: false,
    totpActivo: false,
    rol: { idRolUsuario: 20, nombre: 'Empleado', esFijo: false },
    persona: {
      idPersona: 5,
      nombre: 'Rosa',
      paterno: 'Quispe',
      materno: null,
      tipoDocumento: 'CI',
      documento: '1234567',
      correo: 'rosa@tienda.com',
      telefono: null,
    },
    ...cambios,
  };
}
