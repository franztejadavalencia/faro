# faro-frontend

SPA de FARO: Angular 20.3 (standalone components, signals) + Angular Material 20 (tema M3 propio)
+ Tailwind 4 solo para layout. Consume la API de `faro-backend`. Mapa general y flujo de trabajo:
`../CLAUDE.md`.

- **Una tarea a la vez**, con el flujo de revisión del `CLAUDE.md` raíz
  (`docs/revisiones/<ID>.md`).
- Arquitectura, versiones y convenciones: `../docs/architecture.md` (§1 versiones, §3 carpetas
  y aliases, §12 tema). Qué se porta de SIAP (`D:\SIAP-Dev`): `../docs/base-desde-siap.md`.

## Scripts
| Comando | Qué hace |
|---|---|
| `npm start` | `ng serve` en `http://localhost:4200` (el `CORS_ORIGIN` del backend). Otro puerto: `npx ng serve --port=<n>` |
| `npm run build` | Build de producción en `dist/faro-frontend` |
| `npm test` | Karma + Jasmine en modo watch |
| `npm run test:ci` | Karma una sola vez en Chrome headless |
| `npm run lint` | ESLint (TS y plantillas, con accesibilidad) + Prettier |
| `npm run format` | Prettier sobre `src/` |

API: `environment.apiUrl` (`http://localhost:3000/api` en desarrollo, `/api` en producción).

## Reglas
- **Color solo desde los tokens `--faro-*`** (`src/styles/_tokens.scss`) o los roles de Material
  (`--mat-sys-*`). Nunca hex en un componente. En Tailwind solo existen `bg-faro-*`,
  `text-faro-*`, etc.: la paleta por defecto está apagada.
- **Tailwind solo para layout y espaciado** (`flex`, `grid`, `gap-*`, `p-*`, `m-*`, `w-*`), sin
  preflight. Botones, campos, tablas y diálogos son de Angular Material.
- `src/styles/_paletas.scss` se regenera con el comando de su encabezado; no se edita a mano.
- Ganancia en púrpura y pérdida en naranja (`.ganancia`, `.perdida`), nunca verde o rojo; las
  cifras llevan `.cifra` (ancho fijo). Utilidad, MC y variaciones siempre con signo.
- Íconos con `<mat-icon>nombre</mat-icon>` (Material Symbols Outlined por defecto).
- **Sin** PrimeNG, notiflix, moment ni FontAwesome (decisiones 4 y 34). Antes de portar un
  archivo de SIAP, busca esos imports.
- Montos: llegan como string de la API y no se hace aritmética con ellos en el frontend (solo
  `number` para chart.js, decisión 41).
- `strict: true` y `strictTemplates`; `any` da aviso (decisión 71).
- Un paquete nuevo se instala con versión exacta (`.npmrc` `save-exact`) y se anota en
  `architecture.md` §1 en la misma tarea. Al cerrar: `npm run lint`, `npm run test:ci`,
  `npm run build` y `npm audit --omit=dev`.
- Un alias nuevo (`@<módulo>`) va a `tsconfig.json` sin `baseUrl` (`"./src/..."`, decisión 101)
  y a `architecture.md` §3.
