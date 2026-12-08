/** Rol de un negocio (`GET /api/roles`, espejo de `RolDto`). El Dueño es el único `esFijo`. */
export interface Rol {
  idRolUsuario: number;
  nombre: string;
  descripcion: string | null;
  esFijo: boolean;
}

/** `POST /api/roles`: el rol nace sin permisos. */
export interface CrearRol {
  nombre: string;
  descripcion?: string;
}

export type ActualizarRol = Partial<CrearRol>;

/** Un par `modulo`/`opcion` activo (`PUT /api/roles/:id/permisos`). */
export interface Permiso {
  modulo: string;
  opcion: string;
}

export interface OpcionMatriz {
  codigo: string;
  nombre: string;
  activo: boolean;
}

/** `grupo` es el **nombre** del grupo del menú (`null` = nivel superior), ya en el orden de la matriz. */
export interface ModuloMatriz {
  codigo: string;
  nombre: string;
  grupo: string | null;
  opciones: OpcionMatriz[];
}

/** `GET` y `PUT /api/roles/:id/permisos`: los módulos del negocio con sus opciones válidas. */
export interface MatrizRol {
  rol: Rol;
  modulos: ModuloMatriz[];
}
