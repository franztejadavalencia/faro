import { errorDeClave } from '@seguridad/utils/clave';

export const BASE_DEMO = 'faro_dev';

/** Solo `NODE_ENV=development` y la base `faro_dev`: el seed no toca otra (decisión 60). */
export function exigirEntornoDemo(
  entorno: string | undefined,
  base: string | undefined,
): void {
  if (entorno !== 'development') {
    throw new Error(
      `seed:demo solo corre con NODE_ENV=development (recibió «${entorno ?? ''}»).`,
    );
  }
  if (base !== BASE_DEMO) {
    throw new Error(
      `seed:demo solo siembra la base ${BASE_DEMO} (DB_NAME es «${base ?? ''}»).`,
    );
  }
}

/** `DEMO_CLAVE` del `.env.development`: sin ella el seed se niega y dice cuál falta. */
export function claveDemo(valor: string | undefined): string {
  if (!valor) {
    throw new Error(
      'Falta DEMO_CLAVE en .env.development (clave del dueño «demo» y del cajero; ver .env.example).',
    );
  }
  const error = errorDeClave(valor);
  if (error) throw new Error(`DEMO_CLAVE inválida: ${error}`);
  return valor;
}

export interface AdminDemo {
  usuario: string;
  clave: string;
  nombre: string;
}

/** El admin sale de las `ADMIN_*` que ya usa `seed:admin`; no hay una segunda clave. */
export function adminDemo(variables: {
  ADMIN_USUARIO?: string;
  ADMIN_CLAVE?: string;
  ADMIN_NOMBRE?: string;
}): AdminDemo {
  const faltan = (
    ['ADMIN_USUARIO', 'ADMIN_CLAVE', 'ADMIN_NOMBRE'] as const
  ).filter((nombre) => !variables[nombre]);
  if (faltan.length > 0) {
    throw new Error(
      `Faltan ${faltan.join(', ')} en .env.development (el admin de plataforma de la demo; ver .env.example).`,
    );
  }
  return {
    usuario: variables.ADMIN_USUARIO!,
    clave: variables.ADMIN_CLAVE!,
    nombre: variables.ADMIN_NOMBRE!,
  };
}
