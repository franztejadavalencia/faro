# FARO · Arquitectura

> Estado: **aprobada (tarea A3)**. Fecha: 2026-10-17.
> Plan, preguntas y respuestas: `docs/revisiones/A3.md`. Decisiones: `docs/decisiones.md`.
> Reglas de negocio y cálculo: `docs/spec.md` (este documento no las repite; dice dónde y cómo
> se implementan).

## 1. Versiones

Son las instaladas hoy en SIAP (decisión 3), salvo `typeorm` (decisión 74), Nest (11, decisión 79) y Angular (20.3, decisión 106), leídas de `node_modules/<paquete>/package.json`.
Se fijan **exactas**, sin `^` ni `~`, con `save-exact=true` en el `.npmrc` de cada aplicación
(decisión 25).

### Entorno
| Componente | Versión |
|---|---|
| Node | 22.19.0 en `.nvmrc` (`v22.19.0`); `engines.node` → `>=22.19.0 <23` (B1: el código no depende del parche; los equipos tienen 22.23.1 y SIAP en producción usa 22.22.0 en `ecosystem.config.js`) |
| npm | 10.9.x (`engines.npm`) |
| PostgreSQL | 16.15 (decisión 26) |

### Backend (`faro-backend`)
| Paquete | Versión |
|---|---|
| @nestjs/common, @nestjs/core, @nestjs/platform-express, @nestjs/testing | **11.2.10** (SIAP: 10.4.x). Nest 11 por la decisión 79 (B2b); parche 11.2.7 → 11.2.10 en B8 (decisión 111: `multer` 2.5.0). Sobre Express 5.2.1 (`body-parser` 2.4.0 en el lockfile) y `path-to-regexp` 8 |
| @nestjs/cli | 11.0.24 (trae su propio `typescript` 5.9.3 anidado; `nest build` usa el 5.6.3 del proyecto porque resuelve desde `process.cwd()`) |
| @nestjs/typeorm | 11.0.3 |
| @nestjs/jwt | **11.0.2** (instalada en B4; con `jsonwebtoken` 9.0.3). No 12.x: desde 12.0.0 es solo ESM y Jest 29 no la carga (decisión 86). Sin `@nestjs/passport` |
| @nestjs/throttler | **6.8.0** (D2, decisión 158): sin dependencias, CommonJS (carga con Jest 29), admite Nest 11; `npm audit --omit=dev` en 0. Solo en `POST /api/registro` |
| @nestjs/swagger | **11.4.8** (B8, decisión 111: `js-yaml` 5.5.0) |
| @nestjs/config | 4.0.4 |
| typeorm | **0.3.31** (SIAP: 0.3.20). Parche de seguridad del mismo minor (decisión 74, B2): cierra la inyección SQL en `repository.save`/`update` y en `migration:generate`. Desde 0.3.23, `update({}, …)` y `delete({})` con criterio vacío lanzan error. Con `overrides` `{ "typeorm": { "glob": "14.0.6" } }` en `package.json` (B8, decisión 112); su `minimatch` queda en 11.0.10 (parche de la decisión 164, GHSA-3924-r96c-gp9w): 0.3.31 es el último 0.3.x y pide `glob ^10.5.0`, sin parche para GHSA-3g3m-2fjr-6pw4 ni para su `minimatch` 9 (GHSA-g3hv-75wg-m249). Se quita en cuanto `typeorm` acepte una versión corregida |
| pg | 8.13.0 |
| class-validator / class-transformer | 0.14.1 / 0.5.1 |
| bcrypt / @types/bcrypt | **6.0.0** / 6.0.0 (SIAP: 5.1.1; decisión 80). Instaladas en B3. 6.0.0 trae binarios precompilados (incluye `win32-x64`) y deja `@mapbox/node-pre-gyp`, cuya `tar` vulnerable dejaba 5 hallazgos (1 crítica) en `npm audit`; mismo formato `$2b$`, así que los hashes son compatibles con SIAP. Costo 12 (`seguridad/constants/clave.constants.ts`) |
| reflect-metadata | 0.2.2 |
| dotenv | 16.4.5 (declarada como dependencia directa; en SIAP llega transitiva) |
| rxjs | 7.8.1 |
| decimal.js | nueva en FARO: **10.6.0**, instalada en B2 junto con el transformer y `math.utils` que la usan. Se importa como `import { Decimal } from 'decimal.js'` (export con nombre; el `tsconfig` no tiene `esModuleInterop`) |
| @otplib/totp, @otplib/core, @otplib/uri, @otplib/plugin-crypto-node | **13.5.0** (B5, decisión 94). `@otplib/totp` arrastra `@otplib/hotp` 13.5.0. **No** el paquete `otplib`: sus dependencias `@scure/base` 2 y `@noble/hashes` 2 son solo ESM y Jest 29 no las carga. Se usan desde `seguridad/utils/totp.ts` |
| @scure/base | **1.2.6** (B5): base32 de la 2FA vía `createBase32Plugin` de `@otplib/core`; última 1.x, CommonJS + ESM |
| qrcode / @types/qrcode | **1.5.4** / 1.5.6 (dev) (B5): el QR de la 2FA como PNG en data URL |
| typescript | 5.6.3 |
| jest / supertest / ts-jest | 29.7.0 / 7.0.0 / 29.2.5 |
| eslint / prettier | 8.57.1 / 3.5.3 |
| @typescript-eslint/eslint-plugin, @typescript-eslint/parser | 8.8.1 |
| eslint-config-prettier / eslint-plugin-prettier | 9.1.0 / 5.2.1 |
| @nestjs/schematics | 11.1.0 |
| @types/jest / @types/node / @types/express / @types/supertest | 29.5.13 / 20.16.11 / **5.0.6** / 6.0.2 |
| ts-node / tsconfig-paths / cross-env / source-map-support | 10.9.2 / 4.2.0 / 7.0.3 / 0.5.21 |

Cada tarea instala solo lo que usa (B1): `bcrypt` llega en B3 y `@nestjs/jwt` en B4, con la
versión de esta tabla. No se instalan `ts-node-dev` (§14), `typeorm-ts-node-commonjs` (la CLI de
TypeORM corre con `ts-node -r tsconfig-paths/register`) ni `swagger-ui-express`
(`@nestjs/swagger` 11 trae `swagger-ui-dist`).

**Parches de seguridad** (decisión 74): los del mismo minor se aplican en FARO aunque se aparten
de SIAP, siempre dentro del plan de la tarea que los detecta. Cada tarea corre
`npm audit --omit=dev` al cerrar y anota el resultado. Tras B2 había 15 hallazgos (6 altas,
9 moderadas); la subida a Nest 11 (B2b, decisión 79) los reduce a **2 moderadas**, ambas el
`js-yaml` 5.3.0 de `@nestjs/swagger` (GHSA-r3ph-w7gj-g6xm). Se aceptan: Swagger está apagado
en producción (decisión 70). Se resuelve con Nest 12, que se reevalúa antes del despliegue.

### Frontend (`faro-frontend`)
| Paquete | Versión |
|---|---|
| @angular/core, common, compiler, compiler-cli, forms, platform-browser, router | **20.3.35** (SIAP: 20.2.3). Decisión 106 (F1): 20.2.x tiene 7 hallazgos altos en `npm audit` (XSS, fuga del token XSRF); con 20.3.35 queda en 0. Sin `@angular/animations` (Material 20 no la pide) |
| @angular/cli, @angular/build | **20.3.43** (SIAP: 20.2.1) |
| @angular/material, @angular/cdk | **20.2.14** (SIAP: 20.2.1); aceptan `@angular/core ^20` |
| @angular/material-date-fns-adapter | **20.2.14** (nueva en FARO: `DateFnsAdapter` con locale `es` en lugar del `MomentDateAdapter` de SIAP; A4) |
| typescript | 5.8.3 (el CLI 20.3 propone 5.9; `compiler-cli` acepta `>=5.8 <6.0`) |
| rxjs / zone.js / tslib | 7.8.2 / 0.15.0 / 2.8.1 |
| tailwindcss / @tailwindcss/postcss | 4.1.12 / 4.1.12 (`@tailwindcss/postcss`, nueva en FARO) |
| postcss | 8.5.6 |
| @fontsource-variable/manrope | **5.3.0** (nueva en FARO, F1, decisión 108) |
| material-symbols | **0.49.0** (nueva en FARO, F1, decisión 108; variante Outlined) |
| chart.js | 4.5.1 (instalado en V11, decisión 69) |
| date-fns | 4.1.0 |
| karma / jasmine-core / @types/jasmine | 6.4.4 / 5.1.2 / 5.1.8 |
| karma-chrome-launcher / karma-coverage / karma-jasmine / karma-jasmine-html-reporter | 3.2.0 / 2.2.1 / 5.1.0 / 2.1.0 |
| eslint / @eslint/js / angular-eslint / typescript-eslint / prettier | 9.27.0 / 9.27.0 / **20.7.0** (SIAP: 19.4.0, decisión 107) / 8.32.0 / 3.9.6 |
| eslint-config-prettier / eslint-plugin-prettier | 10.1.8 / 5.5.6 |

`npm audit --omit=dev` del frontend al cerrar F1: **0**. Las dependencias de desarrollo
(herramientas de build, lint y test, que no llegan al navegador) tienen hallazgos; se anotan en
el `## Resultado` de cada tarea.

**No se usan** (decisión 34): `notiflix` (→ `AvisoService` sobre CDK Overlay, decisión 116; no
`MatSnackBar`, que muestra un solo aviso a la vez), `moment` (→ `date-fns`),
`@fortawesome/*` (→ Material Symbols), `primeng` (decisión 4), `dhtmlx-gantt`, `leaflet`.

Un paquete nuevo que no esté en SIAP se agrega con su versión exacta en esta tabla, en la misma
tarea que lo instala.

### TypeScript
`strict: true` en backend y frontend (decisión 33). El código que se porte de SIAP
(`strictNullChecks: false`, `noImplicitAny: false`) se ajusta al portarlo.

## 2. Entorno y base de datos

- PostgreSQL 16.15 local en `localhost:5432`, el mismo servidor que usa SIAP.
- Bases:
  - `faro_dev`: desarrollo (ya existe, vacía).
  - `faro_test`: tests e2e (creada en B1). Los e2e vacían tablas: nunca se apuntan a
    `faro_dev`. El setup de los e2e se niega a correr si `DB_NAME` no termina en `_test`.
- Usuario de base: en desarrollo, `postgres` local. **Pendiente para el despliegue**: un usuario
  propio `faro` con permisos solo sobre sus bases (B1). Ese usuario **no es dueño de las tablas** y no
  tiene `TRUNCATE` ni `ALTER` sobre `bitacora` (B3) ni sobre `asiento` y `asiento_detalle` (D5): el
  trigger de solo inserción no protege del dueño de la tabla, que puede desactivarlo. En
  desarrollo y prueba sigue `postgres`, porque `limpiarBase()` necesita `TRUNCATE`.
- **Pendiente para el despliegue: `seed:admin`** (B3, decisión 82). Hoy el script fija
  `NODE_ENV=development`, corre con `ts-node` y carga las entidades con el glob
  `src/**/*.entity.ts`: no corre en un servidor de producción (sin `src/` ni `ts-node`), así que
  el `debe_cambiar_clave = true` de `production` solo está probado por el e2e. Antes de desplegar:
  una variante compilada (`dist/…/seed-admin.js`, entidades de `dist/`) que respete el
  `NODE_ENV` del servidor.
- **Límite del registro hecho en D2** (decisión 158): `@nestjs/throttler` con el `ThrottlerGuard` solo en
  `RegistroController` (no global, para no afectar el login ni el bloqueo por cuenta). `REGISTRO_LIMITE`
  (5) y `REGISTRO_VENTANA_SEGUNDOS` (3600) en `.env`; la IP depende de `TRUST_PROXY` (decisión 51). El
  almacenamiento es **en memoria**: vale para **una sola instancia** del API; con varias, el límite
  debe ir en el proxy o en un almacén compartido.
- **Pendiente para el despliegue: límite de peticiones por IP** (decisión 92) en `POST /api/auth/*` y en las
  rutas inexistentes; el del registro ya está. El bloqueo por
  cuenta (decisión 53) no frena probar una clave común contra muchas cuentas (password
  spraying; OWASP Authentication Cheat Sheet, ASVS V2.2.1). Antes de publicar: `limit_req` del
  proxy (nginx) o `@nestjs/throttler` sobre `POST /api/auth/*`. Con un proxy delante, la IP real
  solo se ve con `TRUST_PROXY` configurado (decisión 51); si no, todo el tráfico cuenta como una
  sola IP. Desde B9 cubre también la **bitácora de actividad** (decisión 120): todo error sin
  sesión (un 404 de un barrido de rutas, un 401 con un token falso) escribe una fila. El límite
  va también sobre las rutas inexistentes, no solo sobre `POST /api/auth/*`.
- **Pendiente para el despliegue: enrolar la 2FA del admin enseguida** (decisión 95). Hasta que
  el admin enrola, su clave sola permite configurar la 2FA (pasa en todo primer enrolamiento).
  Tras `seed:admin`, el admin entra y enrola **inmediatamente**; la bitácora registra
  `CONFIGURAR_2FA` y `ACTIVACION_2FA` con la IP para poder revisarlo.
- **Pendiente para el despliegue: restablecer la 2FA del admin a mano** (decisión 97; D16 lo hace
  por API solo para el dueño: al admin no lo restablece nadie). Si el admin pierde el teléfono y los códigos de respaldo, en una sola
  transacción sobre su fila: `totp_activo = false`, `totp_secreto = NULL`,
  `totp_ultimo_paso = NULL`, borrar sus filas de `usuario_codigo_respaldo`,
  `version_sesion = version_sesion + 1` (cierra sus sesiones) y una fila en `bitacora`
  (`id_negocio` nulo, su `id_usuario`, `detalle` con el motivo y quién lo hizo). En el
  siguiente login vuelve a `CONFIGURAR_2FA`.
- **Pendiente para el despliegue: retención de `bitacora_actividad`** (decisión 115, B9). Crece
  con cada escritura y cada error; SIAP-Dev no tiene límite. Antes de desplegar se fija cuánto se
  guarda (p. ej. 12 meses) y cómo se borra lo viejo. La `bitacora` de eventos no se borra.
- Variables de entorno en `faro-backend/`:

  | Archivo | Uso | Git |
  |---|---|---|
  | `.env.example` | Plantilla con valores de ejemplo | se commitea |
  | `.env.development` | `npm run start:dev` → `faro_dev` | **ignorado** |
  | `.env.test` | e2e → `faro_test` | **ignorado** |
  | `.env.production` | despliegue | **ignorado** |

  `.env.example` (sin comentarios aquí; el archivo los tiene):
  ```dotenv
  NODE_ENV=development
  PORT=3000
  DB_HOST=localhost
  DB_PORT=5432
  DB_NAME=faro_dev
  DB_USER=postgres
  DB_PASSWORD=cambiar
  JWT_SECRET=
  TOTP_CLAVE_CIFRADO=
  CORS_ORIGIN=http://localhost:4200
  TRUST_PROXY=
  SWAGGER=
  ADMIN_USUARIO=admin
  ADMIN_CLAVE=
  ADMIN_NOMBRE=Administrador de plataforma
  DEMO_CLAVE=
  ```
  - `JWT_SECRET` (decisión 90): **mínimo 32 caracteres**; vacío o corto, la app no arranca. Va
    vacío en `.env.example` para que nadie copie un valor conocido. Se genera con
    `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"` (64
    caracteres, 384 bits).
  - `TOTP_CLAVE_CIFRADO` (B5, decisión 98): **obligatoria**, base64 de exactamente 32 bytes
    (AES-256); vacía o mal formada, la app no arranca. Vacía en `.env.example`; una distinta por
    entorno, la genera el dueño del proyecto con
    `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. **Perderla o
    cambiarla deja ilegibles los secretos TOTP** (todos los usuarios con 2FA tendrían que enrolar
    de nuevo): en producción va respaldada fuera del servidor, junto con `JWT_SECRET`.
  - `src/config/env.validation.ts` valida el `.env` al arrancar (app, CLI de migraciones y e2e):
    si una variable falta o no cumple, la app no arranca y dice cuál.
  - `CORS_ORIGIN`: uno o varios orígenes separados por coma.
  - `TRUST_PROXY`: vacío = sin proxy (`request.ip`); con valor va a `trust proxy` de Express
    (número de proxies, `loopback`, IPs o subredes). `true` y `false` se rechazan (decisión 51).
  - `SWAGGER`: solo cuenta en `production` (ver abajo).
  - `DEMO_CLAVE` (D17, decisión 238): clave del dueño `demo` y del cajero de `npm run seed:demo`; opcional para la app,
    la exige solo el seed, y va vacía en `.env.example`. El admin de la demo sale de las `ADMIN_*` de arriba (no hay una
    segunda clave). Las demás variables de tareas futuras las agrega cada tarea.
  - `ADMIN_USUARIO`, `ADMIN_CLAVE` y `ADMIN_NOMBRE` (B3): opcionales para la app, las exige solo
    `npm run seed:admin`. `ADMIN_CLAVE`: mínimo 8 caracteres y máximo 72 **bytes** (bcrypt ignora el
    resto); vacía en `.env.example` (B4: un valor de ejemplo sería una clave conocida). El admin se siembra con un script, no con una migración (decisión 82): es idempotente
    y no pisa una clave existente. En `production` nace con `debe_cambiar_clave = true` y, tras
    sembrar, se borra `ADMIN_CLAVE` de `.env.production` (OWASP ASVS V2.3.1); en `development` y
    `test` nace con `false`. Los e2e no necesitan estas variables: llaman a
    `sembrarAdminPlataforma()` con una clave generada en el propio test.
- **Credenciales reales solo en los `.env.*` ignorados.** Nunca en `docs/`, en el código ni en
  los tests.
- `.gitignore` en la raíz del repo (decisión 42): `node_modules/`, `dist/`, `.angular/`,
  `coverage/`, `**/.env*` salvo `!**/.env.example`, y `.claude/settings.local.json` (permisos
  locales de cada equipo). `.claude/settings.json` se commitea solo si se crea uno compartido.
- `ConfigModule` (`@nestjs/config`) carga `.env.${NODE_ENV}` (`development` si no hay
  `NODE_ENV`); ya no se usa `dotenv` a mano en `main.ts`. `dotenv` solo lo usan la CLI de
  TypeORM (`src/database/data-source.ts`) y el setup de los e2e, que corren fuera de Nest.
- `synchronize: false` siempre. El esquema se crea **solo con migraciones** de TypeORM, desde la
  primera tabla (decisión 27). Las seeds (plan de cuentas semilla, regímenes, módulos y opciones
  de permisos, admin de plataforma) viven en `src/database/seeds`.
  - Una sola función, `opcionesTypeOrm()` (`src/database/typeorm.config.ts`), arma la conexión
    para la app y para la CLI, con `-c timezone=America/La_Paz` y `applicationName: 'FARO'`.
  - Tabla de migraciones: `migrations` (la de TypeORM). Archivos `<timestamp>-<Nombre>.ts` en
    `src/database/migrations`.
  - Scripts: `migration:create -- src/database/migrations/<Nombre>`,
    `migration:generate -- src/database/migrations/<Nombre>`, `migration:run`,
    `migration:revert`, `migration:show` (sobre `faro_dev`) y `migration:run:test`,
    `migration:revert:test`, `migration:show:test` (sobre `faro_test`).
- Prefijo global `/api`. Swagger en `/api/docs` (JSON en `/api/docs-json`): activo en
  `development` y `test`; en `production` solo con `SWAGGER=true` (B1: no exponer el esquema de
  la API sin decidirlo).
- `GET /api/salud`: chequeo de salud permanente (`SELECT 1`). 200 `{ estado, baseDatos }`; 503
  si la base no responde, sin detalles de la base en la respuesta (van al log). `@Publico()`
  (B4).
- Tests: `npm test` (unit, `src/**/*.spec.ts`, proceso en `TZ=UTC`) y `npm run test:e2e`
  (`test/**/*.e2e-spec.ts`, `NODE_ENV=test`, `--runInBand`). El setup de los e2e migra
  `faro_test`; cada suite llama `limpiarBase()` (`TRUNCATE … RESTART IDENTITY CASCADE` de todo
  `public` salvo `migrations`) en `beforeAll` y levanta la app con `crearApp()`, que usa el mismo
  `configurarApp()` que `main.ts`.

## 3. Carpetas

### Backend
```
faro-backend/
├── src/
│   ├── common/        entities/ (BaseEntity…), reloj/, filters/ (errores), services/ (contexto),
│   │                  subscribers/, interceptors/, decorators/, dto/, types/, errors/, utils/.
│   │                  No importa de seguridad/ ni de dominios (los guards viven en seguridad/)
│   ├── seguridad/     auth, usuario, permiso (módulo, opción, rol)
│   ├── plataforma/    negocio, régimen, sucursal, periodo, correlativo, plan, registro
│   ├── catalogo/      línea, producto, proveedor
│   ├── inventario/    existencia, lote, kardex, ajuste de inventario, valuación PPP/PEPS
│   ├── compras/
│   ├── ventas/        venta, POS
│   ├── gastos/        gasto, categoría de gasto
│   ├── contabilidad/  cuenta, asiento, constructores de asientos, control de cuadre
│   ├── cierre/        cierre y reapertura de mes, resultado mensual
│   ├── analisis/      estado de resultados, ranking, dashboard
│   ├── salud/         GET /api/salud
│   ├── config/        validación de las variables de entorno
│   ├── database/
│   │   ├── typeorm.config.ts   conexión única para la app y la CLI
│   │   ├── data-source.ts      DataSource de la CLI de migraciones
│   │   ├── migrations/
│   │   └── seeds/
│   ├── app.module.ts
│   ├── configurar-app.ts       prefijo, pipes, CORS, trust proxy, Swagger (main.ts y e2e)
│   └── main.ts
└── test/              e2e (supertest), su setup y utils (crearApp, limpiarBase)
```
- Dentro de cada módulo, la misma división que SIAP:
  `controllers/ dto/ entities/ services/ types/ constants/` (y `utils/` si hace falta).
- A diferencia de SIAP, **no hay carpeta intermedia `abc/`**: el módulo cuelga de `src/`.
- Un alias por módulo en `tsconfig.json` (`paths`), repetido en `moduleNameMapper` de Jest:
  `@common`, `@seguridad`, `@plataforma`, `@catalogo`, `@inventario`, `@compras`, `@ventas`,
  `@gastos`, `@contabilidad`, `@cierre`, `@analisis`, `@database`.

### Frontend
```
faro-frontend/src/
├── app/
│   ├── core/       interceptors, guards, servicios de sesión y auth, modelos HTTP
│   ├── shared/     componentes, pipes (moneda), utils
│   ├── layout/     layout (menú lateral + barra superior), header, navbar, sidebar, sidemenu
│   └── domains/<módulo>/   mismos módulos que el backend
├── environments/   apiUrl (desarrollo: http://localhost:3000/api; producción: /api)
└── styles/         styles.scss (tema M3), _tokens.scss (--faro-*), _paletas.scss, tailwind.css
faro-frontend/public/   archivos estáticos (sin favicon hasta que haya logo, decisión 108)
```
Aliases como SIAP: `@environments`, `@core`, `@shared`, `@models`, `@services`, `@guards`,
`@layout` y `@<módulo>`; este último lo agrega la tarea que crea el módulo. Sin `baseUrl`, como el
backend (decisión 101).
Standalone components, signals, `input()`/`output()` y `resource()`.

## 4. Convenciones de nombres

- **Base de datos**: `snake_case`, tablas en singular, `id_<tabla>` para PK y FK
  (`@PrimaryGeneratedColumn({ name: 'id_<tabla>' })`).
- **Restricciones únicas**: índices parciales `WHERE id_estado = 1` que **incluyen
  `id_negocio`** (p. ej. `(id_negocio, codigo)` en `producto`).
- **TypeScript**: `camelCase`; clases `PascalCase`; archivos `kebab-case` con sufijo
  (`producto.entity.ts`, `producto.service.ts`, `producto.controller.ts`).
- **DTOs**: backend `CreateXDto` / `UpdateXDto` / `XFilterDto` en `create-x.dto.ts`,
  `update-x.dto.ts`, `x-filter.dto.ts`; frontend `XCreateDto`, `XUpdateDto`
  (`Entidad[Diferenciador]`, como SIAP).
- **Dominio en español** (entidades, columnas, servicios, rutas). Lo técnico del framework queda
  en inglés (`controller`, `service`, `dto`).
- **Cuentas contables**: el código usa `codigo_sistema` (`CAJA`, `BANCOS`, `CREDITO_FISCAL_IVA`,
  `INVENTARIO`, `DEBITO_FISCAL_IVA`, `IT_POR_PAGAR`, `CAPITAL`, `VENTAS`, `SOBRANTES`,
  `COSTO_VENTAS`, `PERDIDAS_INVENTARIO`, `IT_GASTO`). El código contable (`1.1.4.01`) **nunca**
  aparece en el código: solo en la seed. Las cuentas de gasto 5.2.1.xx se resuelven por
  `categoria_gasto.id_cuenta`.

## 5. Números y montos (decisión 28)

| Uso | Tipo SQL | Ejemplo |
|---|---|---|
| Montos (Bs) | `numeric(14,2)` | bruto, IVA, IT, neto, `existencia.valor`, `debe`, `haber` |
| Costos unitarios | `numeric(14,4)` | `costo_unitario`, `costo_promedio`, costo de lote |
| Cantidades | `numeric(12,3)` | productos por kilo o litro |
| Tasas | `numeric(5,4)` | `tasa_iva = 0.1300`, `tasa_it = 0.0300` |

- **Nada de `types.setTypeParser(1700, parseFloat)`**: `numeric` nunca pasa por `number`.
- Un transformer de TypeORM (`common/utils/decimal.transformer.ts`) convierte `numeric` ↔
  `Decimal` (`decimal.js`). Las entidades declaran esas columnas como `Decimal`.
- Todo cálculo de montos, costos y tasas usa `Decimal`. `common/utils/math.utils.ts` (ampliado
  respecto de SIAP) expone `redondearMonto()` (2 decimales) y `redondearCosto()` (4 decimales),
  con `ROUND_HALF_UP`.
- **API**: los montos salen como **string con 2 decimales** (`"40740.00"`). Costos unitarios,
  cantidades y tasas también salen como string, con su escala (4, 3 y 4 decimales). Los DTOs de
  entrada aceptan string numérico y se validan con `class-validator`. El frontend los modela como
  `string` y solo los formatea (pipe `moneda`), sin aritmética de punto flotante sobre montos.
- **Excepción: gráficos** (decisión 41). Para dibujar con chart.js, el frontend puede convertir el
  string a `number` en el punto donde arma los datos del gráfico. Nunca para calcular (totales,
  porcentajes, diferencias) ni para mostrar montos: etiquetas, tooltips y leyendas usan el string
  de la API con el pipe `moneda`.

### Redondeo del inventario (decisión 29)
Para que el control de cuadre de spec §5.10 (Inventario contable = stock valorado del kardex)
se cumpla siempre:
- `existencia.valor` solo cambia con **los mismos montos ya redondeados a 2 decimales** que van
  al asiento (la línea de Inventario).
- `costo_promedio = valor / cantidad`, redondeado a 4 decimales, se **recalcula en cada
  movimiento**; nunca se acumula por separado. Es un dato derivado, no la fuente del valor.
- Valor de una salida PPP = `min(redondearMonto(cantidad × costo_promedio), valor del saldo)`
  (el **tope**, decisión 196: con el promedio redondeado a 4 decimales, el producto podía superar
  el valor del saldo sin agotar la cantidad), salvo que la salida deje la cantidad en 0: entonces
  se lleva **todo el `valor` restante** (el residuo de centavos). Con el tope puede quedar
  cantidad con valor 0 y promedio 0, que los `CHECK` admiten.
- PEPS: lo mismo por lote (`lote.cantidad_saldo`, `lote.valor_saldo`), con el tope del lote; el
  consumo que agota un lote se lleva su valor restante.
- Hecho en D7: `inventario/utils/valuacion.ts` (unit con la secuencia obligatoria y un test de
  propiedades con semilla sobre 1 000 secuencias en cada método).
- Unit test obligatorio: una secuencia de compras y ventas con costos que no dividen exacto
  termina en stock 0 y valor 0,00, y Σ valores de salida = Σ valores de entrada.

## 6. Aislamiento por negocio (tenant) (decisión 30)

En la preliminar, a nivel de aplicación. Row-Level Security de Postgres queda para la versión
completa.

- Toda tabla de un negocio tiene `id_negocio` (FK a `negocio`) y hereda de `BaseNegocioEntity`
  (`NOT NULL`). Solo `persona`, `usuario` y `rol_usuario`, que pueden ser de plataforma, heredan de
  `BaseNegocioOpcionalEntity` (nullable). Ambas cuelgan de `BaseConNegocioEntity` (decisión 81).
- El JWT lleva `{ idUsuario, idNegocio, versionSesion }` (§11). `RequestContextService` (AsyncLocalStorage de SIAP)
  suma `idNegocio` y `userAgent` (B4, para la bitácora) a `{ idUsuario, ip, url, metodo }`.
- **El filtro por `id_negocio` vive en una base común y no se escribe a mano en cada consulta**:
  - `NegocioRepository<T>` (en `common/utils/`, decisión 77) **envuelve** un `Repository<T>`
    (no hereda de él, para no exponer `save`/`update`/`delete`/`query` sin filtro). Se obtiene
    con `NegocioRepositoryFactory.para(Entidad, manager?)`; con `manager` funciona dentro de una
    transacción. Agrega `id_negocio` del contexto a `find`, `findOne`, `findBy`, `findOneBy`,
    `findAndCount`, `count`, `countBy`, `exists`, `requireActiveEntity()` y
    `createQueryBuilder()`.
    - El filtro **siempre gana**: pisa un `idNegocio` que traiga el `where` (también en cada
      elemento de un `where` en arreglo).
    - **Falla cerrado**: sin `idNegocio` en el contexto (usuario de plataforma o sin sesión)
      lanza 403 en lugar de consultar sin filtro.
    - En su QueryBuilder, `where()` se comporta como `andWhere()` y **`orWhere()` lanza error**
      (`a AND b OR c` trae filas de cualquier negocio): las condiciones OR van en
      `andWhere(new Brackets(...))`. Un builder obtenido con `clone()` ya no lleva esas
      protecciones, pero conserva el filtro.
    - El módulo de plataforma (D16), que sí lee varios negocios, usa repositorios normales
      **solo dentro de `plataforma/`**, con consultas propias y sin datos comerciales.
  - `AuditoriaSubscriber` (solo con `save()`): en inserciones pone `id_negocio` del contexto si
    la entidad no lo trae y lanza `NegocioIncorrectoError` (→ 500) si trae uno distinto. En
    updates rechaza guardar una fila de otro negocio y **cambiar el `id_negocio` de una fila
    existente**, aunque no haya contexto. Sin `idNegocio` en el contexto (registro público,
    seed, plataforma) respeta el de la entidad y el `NOT NULL` hace el resto.
  - Las consultas SQL crudas (reportes, control de cuadre) reciben `idNegocio` como parámetro
    obligatorio de la función que las arma.
- Toda referencia que llega en un DTO (producto, línea, proveedor, categoría, sucursal…) se
  carga con `NegocioRepository` antes de usarse. Si no es del negocio, responde 404 como si no
  existiera.
- Las restricciones únicas incluyen `id_negocio`.
- El admin de plataforma tiene `id_negocio = null`; los guards le niegan las rutas de negocio y
  solo entra a las de plataforma.
- **El guard valida estado en cada request**, no solo la firma y vigencia del JWT: rechaza con
  401 si el usuario está desactivado o si su negocio está suspendido (una consulta indexada
  `usuario` ⨝ `negocio` por request).
- **Test e2e obligatorio**: con dos negocios A y B, B no ve (listar, obtener) ni puede
  referenciar (usar un producto de A en una venta de B) datos de A.

## 7. Modelo de datos

### Entidades base (`common/entities`)
- `BaseEntity`: `fecha_registro`, `fecha_modificacion`, `id_estado` (1 = activo),
  `usuario_registro`, `usuario_modificacion` (como SIAP, `integer` sin FK). Las fechas técnicas
  son **`timestamptz`** (decisión 75; SIAP usa `timestamp` sin zona).
- `BaseConNegocioEntity extends BaseEntity` (abstracta, **sin columna**): lo que miran
  `AuditoriaSubscriber` (`instanceof`) y `NegocioRepository` (genérico). TypeORM conserva la
  primera columna registrada de cada propiedad —la de la clase padre—, así que una subclase no
  puede redeclarar una columna heredada (decisión 81): la columna la ponen las dos bases
  concretas.
- `BaseNegocioEntity extends BaseConNegocioEntity`: `id_negocio` (NOT NULL). Solo la columna: la
  FK a `negocio` la declara cada entidad concreta.
- `BaseNegocioOpcionalEntity extends BaseConNegocioEntity`: `id_negocio` nullable (plataforma).
  Solo para `persona`, `usuario` y `rol_usuario`; cualquier otra tabla lo justifica en su revisión.
- `BaseAnulableEntity extends BaseNegocioEntity`: `anulado`, `fecha_anulacion` (`timestamptz`),
  `usuario_anulacion`, `motivo_anulacion varchar(500)`.
- Se importan de `@common/entities` (barrel); la regla de ESLint prohíbe `BaseEntity` de
  `typeorm`.
- `BaseInmutableNegocioEntity` (decisión 168, la crea D5): solo `id_negocio`, `fecha_registro` y
  `usuario_registro`, sin los campos de modificación ni `id_estado`. Para filas que nunca se
  actualizan: `asiento`, `asiento_detalle`, `kardex_movimiento`, los detalles de documentos y la
  foto del cierre. `NegocioRepository` la acepta para leer (`EntidadDeNegocio`; `requireActiveEntity` no
  compila con ella). **Hecha en D5**: se inserta con `save(repositorio.create(...))` y
  `AuditoriaSubscriber` pone `id_negocio` y `usuario_registro` (decisión 188); no tiene updates.

### Diagrama ER (preliminar)
```mermaid
erDiagram
    negocio ||--o{ sucursal : tiene
    negocio ||--o{ negocio_regimen : historial
    regimen_tributario ||--o{ negocio_regimen : ""
    negocio ||--o{ periodo : ""
    negocio ||--o{ correlativo : ""
    negocio ||--o{ persona : ""
    persona ||--o| usuario : ""
    negocio ||--o{ usuario : ""
    negocio ||--o{ rol_usuario : ""
    rol_usuario ||--o{ usuario : ""
    rol_usuario ||--o{ permiso_rol_usuario : ""
    modulo_sistema ||--o{ modulo_opcion_sistema : "opciones válidas"
    opcion_modulo_sistema ||--o{ modulo_opcion_sistema : ""
    modulo_opcion_sistema ||--o{ permiso_rol_usuario : "FK compuesta"
    usuario ||--o{ usuario_codigo_respaldo : "2FA"
    negocio ||--o{ bitacora : ""
    negocio ||--o{ cuenta : "plan de cuentas"
    cuenta ||--o{ cuenta : padre

    negocio ||--o{ linea : ""
    linea ||--o{ producto : ""
    linea ||--o{ prorrateo_linea : ""
    negocio ||--o{ proveedor : ""
    persona ||--o| proveedor : ""
    negocio ||--o{ categoria_gasto : ""
    cuenta ||--o{ categoria_gasto : "cuenta 5.2.1.xx"

    proveedor |o--o{ compra : "opcional"
    compra ||--|{ compra_detalle : ""
    venta ||--|{ venta_detalle : ""
    ajuste_inventario ||--|{ ajuste_inventario_detalle : ""
    categoria_gasto ||--o{ gasto : ""
    regimen_tributario ||--o{ compra : "régimen de su fecha"
    regimen_tributario ||--o{ venta : ""
    regimen_tributario ||--o{ gasto : ""
    sucursal ||--o{ venta : ""
    sucursal ||--o{ compra : ""
    sucursal ||--o{ ajuste_inventario : ""
    usuario ||--o{ venta : vendedor
    gasto |o--o{ gasto : "copia de recurrente"

    producto ||--o{ compra_detalle : ""
    producto ||--o{ venta_detalle : ""
    producto ||--o{ ajuste_inventario_detalle : ""
    producto ||--o{ existencia : ""
    sucursal ||--o{ existencia : ""
    producto ||--o{ lote : "solo PEPS"
    producto ||--o{ kardex_movimiento : ""
    lote |o--o{ kardex_movimiento : "lote consumido"
    compra_detalle |o--o{ kardex_movimiento : origen
    venta_detalle |o--o{ kardex_movimiento : origen
    ajuste_inventario_detalle |o--o{ kardex_movimiento : origen
    kardex_movimiento |o--o| kardex_movimiento : revertido
    compra_detalle |o--o{ lote : origen
    ajuste_inventario_detalle |o--o{ lote : origen

    compra |o--o{ asiento : ""
    venta |o--o{ asiento : ""
    gasto |o--o{ asiento : ""
    ajuste_inventario |o--o{ asiento : ""
    asiento |o--o| asiento : "id_asiento_revertido"
    asiento ||--|{ asiento_detalle : ""
    cuenta ||--o{ asiento_detalle : ""
    producto |o--o{ asiento_detalle : "auxiliar"

    periodo ||--o| resultado_mensual : "foto al cerrar"
    periodo ||--o{ resultado_mensual_producto : "foto al cerrar"
    linea ||--o{ resultado_mensual_producto : "línea al cerrar"
    producto ||--o{ resultado_mensual_producto : ""
```

### Plataforma
- `negocio`: nombre, NIT opcional, `estado` (`ACTIVO`, `SUSPENDIDO`), `metodo_valuacion`
  (`PPP` | `PEPS`, fijo: no hay endpoint que lo cambie), `criterio_prorrateo`
  (`PORCENTAJE_VENTAS` | `UNIDADES` | `MANUAL_LINEA`), `fecha_inicio` (decisión 59: día 1 de
  un mes entre 12 meses atrás y el actual, `CHECK (extract(day from fecha_inicio) = 1)`; fija:
  no hay endpoint que la cambie). El rango de 12 meses depende de hoy: lo valida
  `errorDeFechaInicio` (`plataforma/utils/fechas-periodo.ts`) en el registro, no un CHECK.
  Hecho en D1 (migración `PlataformaNegocio`): `nit varchar(20)` (5 a 20 dígitos, no único),
  `metodo_valuacion` sin valor por defecto, `criterio_prorrateo` por defecto `PORCENTAJE_VENTAS`.
- `sucursal`: cada negocio tiene al menos la principal (`es_principal`; índice único parcial
  `uq_sucursal_principal`, una principal activa por negocio; nombre único por negocio con
  `lower(nombre)`). Los documentos usan la principal (`SucursalService.principal()`); sin
  `usuario.id_sucursal` hasta la gestión de sucursales de P+ (decisión 145).
- `regimen_tributario`: catálogo global (sin `id_negocio`) con `codigo` (`GENERAL`,
  `SIMPLIFICADO`), `factura`, `tasa_iva`, `tasa_it` (`numeric(5,4)`). Sembrado por la migración
  (General 0,1300 / 0,0300; Simplificado sin factura y tasas 0); `limpiarBase()` no lo vacía.
- `negocio_regimen (id_negocio, id_regimen, fecha_desde)`: `fecha_desde` siempre es el día 1 de
  un mes abierto (`CHECK (extract(day from fecha_desde) = 1)` + validación de periodo en el
  servicio). Único `(id_negocio, fecha_desde)`. El régimen de una fecha es la fila con mayor
  `fecha_desde <= fecha`.
- `periodo (id_negocio, anio, mes, estado)`: `ABIERTO` | `CERRADO`, con fecha y usuario de
  cierre y de reapertura y motivo de reapertura. Único `(id_negocio, anio, mes)`. Reglas
  (decisiones 39 y 59):
  - **Se crea a demanda.** El registro del negocio crea el del mes de `fecha_inicio`. Después,
    el primer documento con fecha de un mes nuevo lo crea `ABIERTO`
    (`INSERT … ON CONFLICT (id_negocio, anio, mes) DO NOTHING`) y luego lo bloquea como en §9.
  - **Fechas válidas de un documento**: no antes de `fecha_inicio` (el primer periodo), en un
    mes **posterior al último periodo `CERRADO`** (exista o no la fila de los meses
    intermedios, decisión 140) y no posteriores a hoy según `Reloj` (§13, decisión 61; nunca
    `CURRENT_DATE` en SQL; sin margen en la medianoche, decisión 146). Si mueve stock, además la
    regla de orden de §7 Inventario. Si no, 400 con mensaje en español. Sin límite de meses
    abiertos a la vez (decisión 141).
  - **`PeriodoService.asegurarAbierto(manager, fecha)`** (D1) es el paso 1 de §9: valida con
    `errorDeFechaDocumento`, inserta con `ON CONFLICT DO NOTHING`, bloquea con `FOR SHARE` y
    vuelve a revisar que siga `ABIERTO`. Antes lee el negocio con `FOR SHARE` (paso 0 de §9,
    decisión 190). 403 sin negocio en el contexto.
  - **Se cierra en orden** desde `fecha_inicio`: el cierre (D13) crea y cierra también los meses
    sin documentos (sin fila), con resultado cero, para que no quede un mes sin cerrar detrás de
    uno cerrado (decisión 140).
  - **Solo se reabre el último mes cerrado** (spec §4.9), con motivo. Al reabrir se borra la foto
    (`resultado_mensual` y `resultado_mensual_producto`) de ese periodo; se regenera al volver a cerrar.
- `correlativo (id_negocio, tipo_documento, ultimo_numero)`: un correlativo **por tipo de
  documento y por negocio** (`COMPRA`, `VENTA`, `GASTO`, `AJUSTE_INVENTARIO`, `ASIENTO`)
  (decisión 37), continuo, sin reinicio por año. Se toma con `CorrelativoService.siguiente`:
  un `INSERT … ON CONFLICT DO UPDATE SET ultimo_numero = ultimo_numero + 1 RETURNING` dentro de
  la transacción del documento, que bloquea la fila hasta el `COMMIT` (sin huecos si revierte)
  y crea el contador si falta (decisión 142).
- Lo que el registro (D2) crea sin contexto (sucursal principal, régimen inicial, primer
  periodo, correlativos en 0) son funciones de `plataforma/utils/negocio-inicial.ts` que
  reciben `idNegocio`, como `crearRolesIniciales`. `crearNegocioDePrueba` de los e2e las usa.

### Seguridad (decisiones 43 a 51; base SIAP, `docs/base-desde-siap.md`)
- `persona` (`BaseNegocioOpcionalEntity`): ficha única por negocio, como `res.partner` de Odoo. Una
  persona puede ser a la vez empleado con usuario y proveedor (y cliente en la versión
  completa). La ficha de un negocio no la ve otro, aunque sea la misma persona real. Las
  personas de los usuarios de plataforma tienen `id_negocio = null`.
  - `tipo` (`NATURAL` | `JURIDICA`), `nombre` (o razón social), `paterno` y `materno`
    (opcionales, solo naturales), `tipo_documento` (`CI` | `NIT` | `OTRO`), `documento`,
    `correo` y `telefono` (opcionales).
  - Único `(id_negocio, tipo_documento, documento)` cuando hay documento y `id_estado = 1`.
    `CHECK`: tipo y número de documento van juntos o ninguno; `paterno` y `materno` solo en
    `NATURAL`. Estados de dominio como `varchar` + `CHECK`, no `ENUM` de Postgres.
  - El nombre para mostrar sale de un helper `nombreCompleto(persona)`, no de un `CONCAT`
    repetido en cada consulta.
- `usuario` (`BaseNegocioOpcionalEntity`; `id_negocio = null` en plataforma): `usuario` (login),
  `clave` (bcrypt, `select: false`), `id_persona` (obligatorio), `id_rol_usuario` (`NOT NULL`, FK
  `fk_usuario_rol_usuario`; B6 sembró el rol de plataforma, se lo asignó al admin y recién entonces
  puso `NOT NULL`, decisión 85), `debe_cambiar_clave`, `totp_secreto` (`text`, `select: false`: guarda el
  texto **cifrado**, nunca el secreto: AES-256-GCM con `TOTP_CLAVE_CIFRADO`, AAD `usuario:<id>`,
  formato `v1:<iv>:<etiqueta>:<cifrado>`; decisión 98), `totp_activo` (CHECK `ck_usuario_totp`:
  activo exige secreto, B5), `totp_ultimo_paso` (antirreúso), `intentos_fallidos` y `bloqueado_hasta` (bloqueo temporal, decisión 53) y `version_sesion` (B4, va en el JWT; decisión 87).
  - **Excepción a §4**: el login es **único en toda la plataforma**, no por negocio, porque el
    login no pide el negocio. Índice único sobre `lower(usuario)` con `id_estado = 1`.
  - `usuario_codigo_respaldo (id_usuario, hash, usado_en, fecha_registro)`: códigos de respaldo de la 2FA, de
    un solo uso (P, decisión 50): 10 por activación, `hash` con bcrypt costo 12 (decisión 96).
- `rol_usuario` (`BaseNegocioOpcionalEntity`): `id_negocio` (null en plataforma), `nombre`,
  `descripcion` y `es_fijo`. Único `(id_negocio, lower(nombre))` con `id_estado = 1` y
  `NULLS NOT DISTINCT` (PG 15+; el rol de plataforma, con `id_negocio` nulo, tampoco se repite;
  índice de expresión en la migración, `synchronize: false`). Los roles **Dueño** (fijo) y
  **Empleado** de un negocio los crea `crearRolesIniciales(manager, idNegocio)`
  (`seguridad/permiso/utils/roles-iniciales.ts`), que llamará el registro (D2); el rol de
  plataforma («Administrador de plataforma», fijo) lo siembra la migración y lo repone
  `asegurarRolPlataforma` (`seed:admin`, `limpiarBase()`). El servicio rechaza editar o borrar
  un rol fijo (409; decisión 44).
- Catálogo global, sin `id_negocio`, **solo por migración** (decisión 45); referencia en
  `seguridad/permiso/constants/catalogo.ts` (decisión 99):
  - `modulo_sistema`: `codigo` (único, estable; lo que escribe `@RequierePermiso`), `nombre`,
    `descripcion`, `route` (frontend; nula en un grupo), `icono` (Material Symbols), `orden`,
    `tipo_modulo` (`GRUPO` | `MENU`: un grupo es un nodo del menú sin permisos propios),
    `ambito` (`NEGOCIO` | `PLATAFORMA`) e `id_grupo_modulo_sistema` (un nivel). 22 módulos de
    negocio (`pos`, `ventas`, `compras`, `inventario`, `ajustes_inventario`, `lineas`, `productos`,
    `proveedores`, `gastos`, `plan_cuentas`, `libro_diario`, `libro_mayor`, `cuadre`,
    `cierre_mensual`, `estado_resultados`, `ranking`, `dashboard`, `negocio`, `categorias_gasto`,
    `usuarios`, `roles`, `bitacora`) y 2 de plataforma (`negocios`, `bitacora_plataforma`).
  - `opcion_modulo_sistema`: `codigo` y `nombre`. Opciones: `ver`, `crear`, `editar`, `eliminar`,
    `anular`, `cerrar`, `reabrir`, `ver_costos` (decisión 49).
  - `modulo_opcion_sistema (id_modulo_sistema, id_opcion_modulo_sistema)`: los **pares válidos**.
    Un módulo solo tiene las opciones que le corresponden (p. ej. `lineas`: ver, crear, editar,
    eliminar; `cuadre`: ver).
- `permiso_rol_usuario (id_rol_usuario, id_modulo_sistema, id_opcion_modulo_sistema, activo)`:
  único por terna y **FK compuesta al par válido** (`fk_permiso_rol_usuario_par`): la base no
  admite un permiso de una opción que el módulo no tiene. Cuelga del rol y no lleva
  `id_negocio`: a un rol solo se llega con `NegocioRepository`, así que los permisos de un rol
  de otro negocio no se alcanzan. El Dueño y el rol de plataforma tienen **todos** los pares de
  su ámbito como filas explícitas; la migración de un módulo nuevo las reparte con
  `otorgarARolesFijos(ejecutor, codigoModulo)` (`database/utils/`) y un e2e exige que todo rol
  fijo los tenga (decisión 99).
- `bitacora` (decisión 51): `id_negocio` (nullable para eventos de plataforma), `id_usuario`
  (nullable: login fallido), `evento`, `detalle` (`jsonb`), `ip`, `user_agent`, `url`,
  `metodo` y `fecha`. **Solo inserción**: mismo trigger `BEFORE UPDATE OR DELETE` que los
  asientos (§7 Contabilidad): la función genérica `fn_solo_insercion()` (SQLSTATE `23001`, que el
  filtro global responde 500) la reutilizan los asientos, el kardex y los detalles de documentos (D5). No hereda de ninguna base, así que
  `NegocioRepository` no la acepta (decisión 84): toda lectura y escritura pasa por un único
  `BitacoraService` (`registrar` en B4, `consultar` en B7) que toma `idNegocio` e `idUsuario` **del
  contexto**, nunca del DTO ni de la ruta, y falla cerrado (403) sin `idNegocio` en `consultar`.
  Excepción (decisión 88): `registrarAcceso(evento, actor, detalle)`, solo para eventos previos a
  la sesión (login en B4, verificación 2FA en B5), con `actor` leído de la fila de `usuario` en el
  servidor o `null`. Solo `plataforma/` lee la bitácora de varios negocios (D16).

### Esquema de dominio de la Fase 2 (D3, decisiones 165 a 180)
Diseñado en D3 (`docs/revisiones/D3.md`), sin código. Cada tabla la crea la tarea que se indica,
con su migración; en `faro-docs/db.drawio` las tablas propuestas están en celeste y pasan a blanco
al implementarse. Convenciones de todas las tablas que siguen:
- **Bases** (decisión 168): `BaseNegocioEntity` para filas que cambian (catálogo, saldos);
  `BaseAnulableEntity` para cabeceras de documento; `BaseInmutableNegocioEntity` para filas que
  nunca se actualizan (asientos, kardex, detalles, foto del cierre).
- **FK compuestas** (decisión 169): toda FK a una tabla de un negocio va como
  `(id_<tabla>, id_negocio)` contra `uq_<tabla>_negocio (id_<tabla>, id_negocio)` de la tabla
  destino; las FK a `negocio` y a `regimen_tributario` son simples. D4 creó el de `persona`
  (decisión 181, destino de `proveedor`); D5 agrega ese índice a
  `sucursal`, `usuario`, `periodo` y `categoria_gasto`, y a `cuenta`
  `uq_cuenta_referencia (id_cuenta, id_negocio, usa_auxiliar_producto)`. Ninguna tabla existente
  gana columnas. TypeORM las declara con `@JoinColumn([...])` y el mismo `foreignKeyConstraintName` en cada
  elemento (`JoinColumnCompuesta`, `common/utils/columnas.ts`), también las de 3 y 4 columnas que comparten
  `id_producto` e `id_sucursal`: verificado en D4 y D5, sin plan B.
- **Hecho en D5** (migración `NucleoEsquema`): existencias, lotes, kardex, los cuatro documentos con sus
  detalles y los asientos, con los triggers `fn_solo_insercion`, `fn_documento_solo_anulacion` y
  `fn_asiento_cuadrado`. Columnas de montos con `ColumnaMonto`, `ColumnaCosto` y `ColumnaCantidad`.
- Montos `numeric(14,2)`, costos y precios unitarios `numeric(14,4)`, cantidades `numeric(12,3)`,
  porcentajes `numeric(5,2)` (§5). Dominios como `varchar` + `CHECK`. Únicos con
  `WHERE id_estado = 1` solo en las tablas que se desactivan.
- `periodo`, `negocio`, `correlativo` (ya tiene `COMPRA`, `VENTA`, `GASTO`, `AJUSTE_INVENTARIO` y
  `ASIENTO`; el inventario inicial usa `AJUSTE_INVENTARIO`) y `regimen_tributario` no cambian.

### Catálogo (D4, hecho; decisiones 181 a 186)
Migración `CatalogoBase`; código en `catalogo/`. Rutas (todas con `@RequierePermiso`; `DELETE` desactiva y
`POST /:id/reactivar` reactiva, decisión 183; listados paginados con `pagina` y `tamano`):
`/api/lineas` (módulo `lineas`), `/api/productos` (`productos`; `?q=` busca por código o nombre, `?idLinea=`),
`/api/proveedores` (`proveedores`; `GET /personas?q=` busca la persona, decisión 184) y
`/api/negocio/prorrateo-lineas` (`negocio.ver` / `negocio.editar`, decisión 185). El producto no
devuelve costos hasta D7 (decisión 182). **Desde D7** (decisión 197), todo `ProductoDto` trae
`stock` (3 decimales), `costoPromedio` (4) y `valor` (2) de su `existencia` en la sucursal
principal (en 0 sin fila); el controlador lleva `@OmitirSinVerCostos(MODULOS.PRODUCTOS,
['costoPromedio', 'valor'])`: sin `productos.ver_costos`, el stock sigue visible (el POS lo
necesita) y el costo y el valor no salen. `DELETE` de un producto con stock responde 409
(decisión 183): bloquea el producto `FOR UPDATE` y lee su existencia.
- `linea` (`BaseNegocioEntity`): `id_linea`, `id_negocio`, `nombre varchar(100)`.
  `uq_linea_nombre (id_negocio, lower(nombre)) WHERE id_estado = 1` (índice de expresión,
  `synchronize: false`) y `uq_linea_negocio`. La usan D4, D13 y D14.
- `producto` (`BaseNegocioEntity`): `id_producto`, `id_negocio`, `id_linea` (NOT NULL, FK
  compuesta: el prorrateo y el estado por línea la necesitan), `codigo varchar(30)`,
  `nombre varchar(150)`, `unidad varchar(10)` (por defecto `UNIDAD`; `CHECK IN ('UNIDAD',
  'KILOGRAMO', 'LITRO', 'METRO')`; con `UNIDAD` la cantidad es entera, lo valida el servicio),
  `precio_venta numeric(14,2)` (`>= 0`, impuestos incluidos), `stock_minimo numeric(12,3)`
  (por defecto 0, `>= 0`). `uq_producto_codigo (id_negocio, lower(codigo)) WHERE id_estado = 1`,
  `uq_producto_negocio`, `ix_producto_linea (id_negocio, id_linea)`. La búsqueda del POS es un
  `ILIKE` sin índice trigram. Engancha a futuro: `codigo_barras`.
- `proveedor` (`BaseNegocioEntity`, decisión 43): `id_proveedor`, `id_negocio`, `id_persona`
  (FK compuesta) y solo los datos comerciales (`notas varchar(500)`). Nombre, documento y
  contacto viven en `persona`. `uq_proveedor_persona (id_negocio, id_persona) WHERE
  id_estado = 1`, `uq_proveedor_negocio`. El futuro `cliente` (versión completa) seguirá el mismo
  patrón.
- `prorrateo_linea` (`BaseNegocioEntity`, decisiones 143 y 175): `id_prorrateo_linea`,
  `id_negocio`, `id_linea` (FK compuesta), `porcentaje numeric(5,2)` (`> 0 AND <= 100`).
  `uq_prorrateo_linea (id_negocio, id_linea) WHERE id_estado = 1`. Un `PUT` reemplaza el juego
  completo y exige que sume 100; el cierre lo vuelve a exigir. Es la configuración vigente: rige
  en el próximo cierre, como `negocio.criterio_prorrateo` (decisión 144).

### Documentos (decisión 37; esquema hecho en D5, servicios en D8 a D11)
Una tabla por tipo, con cabecera y detalle: `ajuste_inventario` / `ajuste_inventario_detalle`,
`compra` / `compra_detalle`, `venta` / `venta_detalle` y `gasto` (sin detalle). **El inventario
inicial es un ajuste de tipo `INICIAL`.**

Todas las cabeceras:
- heredan de `BaseAnulableEntity` (`anulado`, `fecha_anulacion`, `usuario_anulacion`,
  `motivo_anulacion`);
- llevan `numero` (correlativo por tipo y negocio, `uq_<doc>_numero (id_negocio, numero)`),
  `fecha`, `id_sucursal` (FK compuesta; la principal, decisión 145) e
  `ix_<doc>_fecha (id_negocio, fecha)` (listados, `hayDocumentosDesde` y el mes de D12 y D13);
- **solo se anulan, nunca se editan ni se borran** (decisión 174): el trigger
  `fn_documento_solo_anulacion` rechaza `DELETE` y solo deja pasar `anulado` de `false` a `true`
  con sus tres campos y la auditoría (compara `to_jsonb(NEW)` y `to_jsonb(OLD)` sin esos campos);
  responde `23001` → 500. `anularRegistro(manager, …)` es el único `UPDATE`.

Los detalles son `BaseInmutableNegocioEntity`, de solo inserción (`fn_solo_insercion`), con
`uq_<detalle>_producto (id_<doc>, id_producto)` (un producto una vez por documento) y
`uq_<detalle>_negocio`. Compra, venta y gasto guardan además (decisiones 14 y 180):
- `id_regimen` (FK simple): el régimen vigente en su fecha (no se recalcula si cambia después);
- el desglose por cabecera y por línea, con `CHECK` de la resta y `descuento = 0` hasta la
  versión completa (spec §7, pregunta cerrada 3);
- `medio_pago` `EFECTIVO` | `BANCO` (`CHECK`; el QR del POS es `BANCO`).

**`ajuste_inventario`** (D8): `tipo varchar(15)` (`CHECK IN ('INICIAL', 'MERMA', 'ROTURA',
'VENCIMIENTO', 'CONTEO', 'SOBRANTE')`), `motivo varchar(500)` NOT NULL. **Sin `id_regimen` ni
totales** (decisión 180): no tiene impuestos. Puede haber varios `INICIAL`, todos con fecha
`fecha_inicio`; un producto entra una sola vez en un inicial vigente (decisión 178, lo valida D8).
- `ajuste_inventario_detalle`: `id_ajuste_inventario`, `id_producto`, `signo smallint`
  (`CHECK IN (1, -1)`), `cantidad numeric(12,3)` (`> 0`), `costo_unitario numeric(14,4)` (`>= 0`;
  en una entrada lo da el usuario o el costo vigente, en una salida la valuación) y
  `valor numeric(14,2)` (`>= 0`, el monto del asiento, decisión 29).
- **Hecho en D8** (`AjusteInventarioService`, decisiones 199 a 203). Rutas
  `/api/ajustes-inventario` (`GET` paginado con `desde`, `hasta` —por defecto el mes en curso—,
  `tipo` e `incluirAnulados`; `GET /:id`; `POST`; `POST /:id/anular` con `AnularDto`), con
  `ajustes_inventario.ver`, `crear` y `anular`; sin `ver_costos` se omiten `costoUnitario`, `valor`
  y `totalValor`.
  - El tipo da el signo: `INICIAL` y `SOBRANTE` entran; `MERMA`, `ROTURA` y `VENCIMIENTO` salen.
    El `CONTEO` recibe la **cantidad contada** y la línea guarda la diferencia con su signo; si todas
    dan 0, 400 (decisión 199).
  - El `INICIAL` toma `fecha_inicio` y exige el costo de cada línea. Con las existencias bloqueadas,
    un producto no entra si ya está en un inicial vigente ni si tiene en el kardex un movimiento que
    no viene de un `INICIAL`, aunque sea del mismo día (decisión 202, ajusta la 178).
  - Una entrada sin costo toma el `costo_promedio`; si es 0, 400 «Indique el costo unitario…». Un
    `"0"` explícito entra sin asiento (decisiones 191 y 201).
  - Una salida toma su valor de `InventarioService.valuarSalida` **antes** de insertar la línea, y
    `registrarSalida` lo comprueba con `valorEsperado` (decisión 200; el molde de `venta_detalle.costo`).
  - La anulación va a la bitácora (`ANULACION_DOCUMENTO`, después del `COMMIT`, decisión 203) y
    muestra quién anuló con `conUsuarioAnulacion` (`seguridad/utils/usuario-anulacion.ts`).
- **Stock valorado y kardex** (D8, `InventarioConsultaService`): `GET /api/inventario/stock`
  (`q`, `idLinea`, `soloBajoMinimo`; productos activos con `unidad`, `stock`, `stockMinimo`, `bajoMinimo`,
  `costoPromedio`, `valor` y el `totalValor` de todo el filtro) y
  `GET /api/inventario/kardex/:idProducto` (`desde` y `hasta`, paginado; `saldoAnterior` y cada
  movimiento con su documento; `producto` trae su `unidad`), con `inventario.ver`; sin `inventario.ver_costos` quedan solo las
  cantidades.

**`compra`** (D9): `id_proveedor` **nullable** (decisión 177, «sin proveedor»), `id_regimen`,
`con_factura boolean`, `numero_factura varchar(30)` (`CHECK (con_factura OR numero_factura IS
NULL)`; para el libro de compras de la versión completa), `medio_pago`, `total_bruto`,
`total_descuento`, `total_iva`, `total_neto` (`ck_compra_neto`: `total_neto = total_bruto −
total_descuento − total_iva`; neto = costo; sin IT), `observacion varchar(500)`. `con_factura`
solo si el régimen factura (lo valida el servicio).
- `compra_detalle`: `id_compra`, `id_producto`, `cantidad`, `precio_unitario numeric(14,4)` (lo
  pagado por unidad), `bruto`, `descuento`, `iva`, `neto` (`ck_compra_detalle_neto`) y
  `costo_unitario numeric(14,4)` = `round(neto / cantidad, 4)`, lo que entra al kardex.
- **Hecho en D9** (`CompraService`, decisiones 204 y 205), con el molde de D8. Rutas `/api/compras`
  (`GET` paginado con `desde`, `hasta`, `idProveedor` e `incluirAnulados`; `GET /:id`; `POST`;
  `POST /:id/anular`), con `compras.ver`, `crear` y `anular`.
  - Cada línea llega con **cantidad e importe** (lo pagado, decisión 204): `bruto = importe`, el IVA
    del total por mayor resto (`tasasDelDocumento('COMPRA', …)`), `neto = bruto − iva`, y
    `precio_unitario` y `costo_unitario` como `importe / cantidad` y `neto / cantidad` a 4
    decimales. El kardex recibe el `neto` exacto.
  - El régimen es el vigente en la fecha (`RegimenService.vigenteEn`, después de `asegurarAbierto`);
    con un régimen que no factura, `conFactura` → 400. `numeroFactura` es opcional y solo con factura.
    El proveedor, si viene, activo y del negocio (404).
  - Sin `compras.ver_costos` se omiten **todos los montos** (`precioUnitario`, `bruto`, `descuento`,
    `iva`, `neto`, `costoUnitario` y los totales, decisión 205): quedan el proveedor, la fecha, la
    factura, el medio de pago, los productos y las cantidades. Cada línea trae su `unidad` (V4, decisión 278).
  - **`claveEnvio`** opcional (D11, decisión 212): `clave_envio uuid` con `uq_compra_clave_envio
    (id_negocio, clave_envio) WHERE clave_envio IS NOT NULL` (migración `ClaveEnvioDocumentos`). El
    reenvío del mismo usuario responde 200 con la compra guardada; la clave de otro usuario, 400.

**`venta`** (D10): `tipo varchar(10)` (`CHECK IN ('POS', 'RESUMEN')`), `id_usuario` (el vendedor,
FK compuesta a `usuario`; el listado por empleado, decisión 180), `id_regimen`, `medio_pago`,
`clave_envio uuid` (decisión 119; `uq_venta_clave_envio (id_negocio, clave_envio) WHERE
clave_envio IS NOT NULL`), `total_bruto`, `total_descuento`, `total_iva`, `total_it`,
`total_neto` (= VN; `ck_venta_neto`: `total_neto = total_bruto − total_descuento − total_iva −
total_it`) y `total_costo`. `ix_venta_usuario (id_negocio, id_usuario, fecha)`. El `numero` es
el del comprobante interno.
- `venta_detalle`: `id_venta`, `id_producto`, `cantidad` (las unidades del prorrateo),
  `precio_unitario numeric(14,4)`, `bruto`, `descuento`, `iva`, `it`, `neto` (VN_i) y `costo`
  (CV_i), con `ck_venta_detalle_neto`.
- **Hecho en D10** (`VentaService`, decisiones 206 a 209), con el molde de D8. Dos formas de vender
  y un núcleo común (`registrar`): `asegurarAbierto` → régimen de la fecha → existencias → el
  **costo** de cada línea con `valuarSalida` antes de insertarla (400 «No hay stock suficiente de X…»,
  spec §4.6) → `armarVenta` (`ventas/utils/venta.ts`: `tasasDelDocumento('VENTA', …)` y
  `desglosarImpuestos`, IVA e IT del total por mayor resto) → correlativo `VENTA`, cabecera y líneas →
  `registrarSalida` con `valorEsperado = costo` (en PEPS, una fila por lote) → **un asiento** con la
  venta y su costo (`construidoDeVenta` = `unirAsientos(asientoVenta, asientoCostoVenta)`, decisión
  170).
  - **POS** (`POST /api/pos/ventas`, `pos.crear`): `{ claveEnvio (uuid), medioPago, lineas:
    [{ idProducto, cantidad }] }`. Fecha de hoy (`Reloj`), vendedor de la sesión y **precio del
    catálogo** leído en el servidor (decisión 206): `precio_unitario = precio_venta` y `bruto =
    redondearMonto(cantidad × precio)`; un `precio` o una `fecha` en el cuerpo → 400
    (`forbidNonWhitelisted`). Responde el **comprobante** (`ComprobanteDto`): `negocio { nombre, nit }`,
    número, fecha, `horaRegistro`, `cajero`, medio de pago, líneas con `unidad`, cantidad, precio e importe,
    `total` y `anulado`; **sin costos**. `GET /api/pos/ventas/:id` (`pos.ver`) lo reimprime; una
    venta resumida ahí → 404.
  - **Resumida** (`POST /api/ventas`, `ventas.crear`): `{ fecha, idUsuario?, medioPago, claveEnvio?,
    lineas: [{ idProducto, cantidad, importe }] }`. Fecha en un mes abierto; el vendedor, activo y
    del negocio (404), por defecto el de la sesión; **cantidad e importe** como las compras (decisión
    207): `bruto = importe`, `precio_unitario = redondearCosto(importe / cantidad)`. Responde `VentaDto`.
  - **Envíos con clave** (decisiones 119, 208 y 209): antes de validar nada se busca la venta del
    negocio con esa clave; si la registró el mismo usuario y es del mismo tipo, se devuelve marcada
    con `comoRepetido` y `EnvioRepetidoInterceptor` responde **200**; si no, 400 «La clave de envío
    ya se usó en otra venta.». Si el registro falla y la clave ya está guardada (otro envío con la
    misma clave terminó primero: `uq_venta_clave_envio` o el stock que ya vendió), se devuelve esa.
    No se compara el carrito: manda la primera venta guardada.
  - Anular: `POST /api/ventas/:id/anular` (`ventas.anular`, `AnularDto`) repone el stock y, en PEPS,
    los lotes exactos (siempre se puede, decisión 56), con la fecha de la decisión 55 (400 si cae en
    otro mes); bitácora `ANULACION_DOCUMENTO` con `documento: 'VENTA'`.
  - Lecturas (`ventas.ver`): `GET /api/ventas` paginado con `desde` y `hasta` (por defecto **hoy**),
    `idUsuario`, `tipo` e `incluirAnulados`; cada fila con número, fecha, tipo, `vendedor`, régimen,
    medio de pago, totales (`totalNeto` = VN), `cantidadLineas` y la anulación, y la página con
    `resumen { cantidad, totalBruto, totalNeto }` de todo el filtro **sin anuladas**.
    `GET /api/ventas/:id` con sus líneas (cada una con su `unidad`, decisión 284) y `fechaRegistro`. Sin `ventas.ver_costos` se omiten
    `costo` y `totalCosto` (la venta neta y los impuestos no son costos, decisión 49).

**`gasto`** (D11): `id_categoria_gasto` (FK compuesta; de ahí sale la cuenta `5.2.1.NN`),
`descripcion varchar(300)`, `id_regimen`, `con_factura`, `numero_factura`, `medio_pago`, `bruto`
(`> 0`), `iva`, `neto` (`ck_gasto_neto`: `neto = bruto − iva`), `es_recurrente boolean` (por
defecto `false`) e `id_gasto_origen` (FK compuesta a sí misma: el gasto del que se copió).
`uq_gasto_origen (id_gasto_origen) WHERE id_gasto_origen IS NOT NULL AND NOT anulado`: copiar los
recurrentes dos veces no duplica. `clave_envio uuid` con `uq_gasto_clave_envio` (D11, decisión 212).
- **Hecho en D11** (`GastoService`, decisiones 210 a 212), con el molde de D8 sin lo de stock (un
  gasto no mueve existencias ni tiene regla de orden). El núcleo (`registrarEn`): `asegurarAbierto`
  → régimen de la fecha (`conFactura` con un régimen que no factura → 400) → la categoría activa y
  del negocio (404) → `armarGasto` (`gastos/utils/gasto.ts`: `tasasDelDocumento('GASTO', …)`, IVA
  13 % solo con factura, nunca IT; `neto = bruto − iva`) → correlativo `GASTO` y cabecera → el
  asiento (`construidoDeGasto` = `asientoGasto`: la subcuenta de la categoría con el neto y el
  crédito fiscal contra Caja o Bancos).
  - `POST /api/gastos` (`gastos.crear`): `{ fecha, idCategoriaGasto, descripcion, monto, conFactura,
    numeroFactura?, medioPago, esRecurrente?, claveEnvio? }`; el monto es lo pagado (`> 0`) y
    `numeroFactura` solo con factura. Con `claveEnvio`, el reenvío responde 200 (decisión 212).
  - **Copia de recurrentes** (decisiones 210 y 211): `GET /api/gastos/recurrentes?fecha=`
    (`gastos.ver`; por defecto hoy) lista los recurrentes vigentes del mes anterior con `yaCopiado` y
    `copia`; `POST /api/gastos/copiar-recurrentes` (`gastos.crear`) recibe `{ fecha, gastos:
    [{ idGastoOrigen, monto?, numeroFactura?, esRecurrente? }] }` y, en una transacción, bloquea los
    orígenes `FOR UPDATE` en orden de id (del negocio, 404; vigentes, recurrentes y del mes anterior,
    400), registra los que no tienen copia vigente (categoría desactivada → 400 con su nombre;
    `conFactura` solo si el régimen de `fecha` factura) y responde `{ copiados, yaCopiados }`. Sin
    clave: ya es idempotente.
  - Anular (`POST /api/gastos/:id/anular`, `gastos.anular`): con **la fecha del gasto** (decisión 55;
    un mes cerrado → 400), asiento inverso y bitácora `ANULACION_DOCUMENTO` (`documento: 'GASTO'`).
    Anular una copia la libera; anular un origen no toca sus copias.
  - Lecturas (`gastos.ver`): `GET /api/gastos` paginado con `desde` y `hasta` (por defecto el mes en
    curso), `idCategoriaGasto`, `conFactura`, `soloRecurrentes` e `incluirAnulados`, y
    `resumen { cantidad, totalBruto, totalIva, totalNeto }` de todo el filtro sin anulados;
    `GET /api/gastos/:id`. Sin `@OmitirSinVerCostos`: el módulo no tiene `ver_costos` (decisión 49).

### Inventario (esquema hecho en D5, servicio hecho en D7)
`InventarioService` (`inventario/services/inventario.service.ts`, exportado por `InventarioModule`;
decisiones 194 a 198). Recibe el `manager` del documento y toma el negocio del contexto:
- `bloquearExistencias(manager, { idSucursal, idProductos, fecha })`, el paso 2 de §9: valida que
  la sucursal sea del negocio; crea las existencias que faltan (`INSERT … ON CONFLICT DO NOTHING`,
  en orden de `id_producto`); las bloquea `FOR UPDATE` en ese orden y exige haberlas bloqueado
  todas (`uq_existencia` no lleva `id_negocio`); lee sus productos `FOR SHARE` (400 si uno está
  desactivado, decisión 198); aplica la regla de orden (400); y lee `metodo_valuacion`. Devuelve
  `ExistenciasBloqueadas` (con la fecha de los movimientos), lo único que aceptan los demás métodos.
- `bloquearParaAnular(manager, { idSucursal, idProductos, fechaOriginal })`: el mismo bloqueo, y la
  fecha de la decisión 55 (`fechaDeAnulacion`, `inventario/utils/orden-fechas.ts`): 400 si cae en
  otro mes, con el mensaje que sugiere el ajuste de inventario (spec §7).
- `registrarEntrada` (kardex `ENTRADA` y, en PEPS, su lote) y `registrarSalida` (400 sin stock; en
  PEPS una fila por lote consumido) devuelven el valor del movimiento, que va al asiento.
- `revertirMovimientos(manager, bloqueadas, origen)`: una fila inversa por cada original de la
  línea (409 si ya se revirtió; `uq_kardex_revertido`). Una salida se repone (en PEPS, los lotes
  exactos). Una entrada solo se revierte con su lote sin consumir (PEPS) o sin **salidas vigentes**
  posteriores (PPP: una `SALIDA` original sin reversión, decisión 194); si no, 400.
- Los lotes no se bloquean aparte: todo lo que escribe un lote tiene bloqueada su existencia.

- `existencia` (`BaseNegocioEntity`; es el saldo): `id_producto`, `id_sucursal` (FK compuestas),
  `cantidad numeric(12,3)` (`>= 0`: no hay stock negativo, spec §7), `valor numeric(14,2)`
  (`>= 0`), `costo_promedio numeric(14,4)` (`>= 0`) y `fecha_ultimo_movimiento date` (nullable).
  - `ck_existencia_cero`: `cantidad > 0 OR valor = 0`.
  - `ck_existencia_promedio`: `cantidad = 0 OR costo_promedio = round(valor / cantidad, 4)`. El
    `round()` de PostgreSQL redondea los empates igual que `redondearCosto` (decisión 179; e2e en
    D5: 1,00 / 32 → 0,0313). Con stock 0 conserva el último promedio, para valuar un sobrante.
  - `uq_existencia (id_producto, id_sucursal)`, `uq_existencia_negocio`,
    `ix_existencia_sucursal (id_negocio, id_sucursal)` (stock valorado).
  - Se crea a demanda en el primer movimiento (`INSERT … ON CONFLICT DO NOTHING`) y se bloquea al
    registrar (§9).
- `lote` (`BaseNegocioEntity`; solo PEPS; es una **capa de valoración**, no un lote de
  trazabilidad): `id_producto`, `id_sucursal`, `fecha` (la de la entrada; ordena el consumo),
  origen `id_compra_detalle` o `id_ajuste_inventario_detalle` (`ck_lote_origen`: exactamente
  uno), `cantidad_inicial` (`> 0`), `costo_unitario`, `valor_inicial` (el valor exacto que entró),
  `cantidad_saldo` (`BETWEEN 0 AND cantidad_inicial`) y `valor_saldo` (`BETWEEN 0 AND
  valor_inicial`), con `ck_lote_cero` (`cantidad_saldo > 0 OR valor_saldo = 0`).
  `uq_lote_referencia (id_lote, id_negocio, id_producto, id_sucursal)` (destino del kardex) e
  `ix_lote_consumo (id_producto, id_sucursal, fecha, id_lote) WHERE cantidad_saldo > 0`. Anular
  una entrada sin consumir deja sus saldos en 0.
- `kardex_movimiento` (`BaseInmutableNegocioEntity`, solo inserción): una fila por movimiento **y
  por lote consumido**, con `id_producto`, `id_sucursal`, `fecha`, `tipo` (`ENTRADA` |
  `SALIDA`), la línea de origen (`id_compra_detalle`, `id_venta_detalle` o
  `id_ajuste_inventario_detalle`; `ck_kardex_origen`: exactamente una), `id_lote` (PEPS; FK
  `(id_lote, id_negocio, id_producto, id_sucursal)`), `id_kardex_movimiento_revertido` (la
  anulación; `uq_kardex_revertido`), `cantidad` (`> 0`), `costo_unitario`, `valor`, y el saldo de
  cantidad y de valor después del movimiento (`ck_kardex_saldo_cero`). Por eso una anulación
  repone los lotes exactos y con el mismo costo (spec §5.2).
  `ix_kardex_producto (id_producto, id_sucursal, fecha, id_kardex_movimiento)`: kardex por
  producto, «hay salidas después de esta entrada» (decisión 56) y el **stock valorado a fin de
  mes** para el cuadre de un mes pasado (D12).
- **Orden de fechas** (decisión 54, spec §5.2): un documento que mueve stock exige
  `fecha ≥ existencia.fecha_ultimo_movimiento` de cada uno de sus productos en la sucursal; el
  mismo día se permite y dentro del día manda el orden de registro (`id`). Se valida en el paso 2
  de §9, con la fila ya bloqueada, así que no agrega bloqueos. Con esta regla el saldo guardado
  en cada fila del kardex siempre es correcto y el disponible es `existencia.cantidad` (no se
  porta `disponibleAlDia` de SIAP). Los gastos no tienen regla de orden.
- **Valuación** (decisión 58): el costo se persiste al registrar. Funciones puras en
  `inventario/utils/valuacion.ts` (`entradaPPP`, `salidaPPP`, `entradaPEPS`,
  `consumirLotesPEPS`, `reponerLotesPEPS`), con `Decimal` y la regla de redondeo de §5;
  `consumirLotesPEPS` devuelve las asignaciones salida → lote (cantidad y costo) que alimentan
  el kardex por lote consumido. Sin recálculo al vuelo como `calcularFifo` de SIAP.
- **Anulación** (decisiones 55 y 56, spec §5.2):
  - Fecha: `max(fecha original, fecha_ultimo_movimiento de sus productos)`; si cae en otro mes
    que el original, 400 con un mensaje que explica por qué y que se corrige con un ajuste de
    inventario. Esa misma fecha llevan el kardex de la anulación y el asiento inverso.
  - Una entrada (compra, ajuste positivo, `INICIAL`) solo se anula si no hay salidas de esos
    productos en la sucursal posteriores a ella (en PEPS: `cantidad_saldo = cantidad_inicial`
    en sus lotes). Una salida siempre se puede anular.

### Contabilidad
- `cuenta`: `codigo`, `nombre`, `tipo` (activo, pasivo, patrimonio, ingreso, costo, gasto),
  `naturaleza` (deudora | acreedora), `usa_auxiliar_producto`, `codigo_sistema` (nullable;
  único por negocio) e `id_cuenta_padre`. Se crea por negocio desde la seed (spec §5.8); solo
  lectura en la preliminar, con la excepción de las subcuentas de gasto que siguen.
  **Hecha en D2** (migración `RegistroPlanCuentas`, decisión 156): `tipo` y `naturaleza` en mayúsculas con
  `CHECK`, único `(id_negocio, codigo)` y único parcial `(id_negocio, codigo_sistema)`. Se siembra con
  `crearPlanDeCuentasInicial` (`contabilidad/utils/plan-inicial.ts`, datos en
  `contabilidad/constants/plan-cuentas.constants.ts`): las 12 hojas de spec §5.8 más la agrupadora `5.2.1`
  (`codigo_sistema` `GASTOS_OPERACION`, decisión 157). D5 le agrega `uq_cuenta_referencia`.
- `categoria_gasto (id_negocio, nombre, id_cuenta)` (spec §4.3) (decisión 40):
  - Crear una categoría crea, **en la misma transacción**, su subcuenta `5.2.1.NN` (el siguiente
    número bajo la cuenta padre 5.2.1 del negocio, tomado con bloqueo sobre la cuenta padre) y la
    vincula en `categoria_gasto.id_cuenta`. La subcuenta no usa auxiliar de producto ni tiene
    `codigo_sistema`.
  - Desactivar la categoría (`id_estado = 0`) no borra ni desactiva la cuenta: sus asientos
    siguen apuntando a ella.
  - **Hecho en D2** (decisión 162): `crearCategoriaGasto(manager, idNegocio, nombre)` en
    `gastos/utils/categorias-gasto.ts` (bloqueo `FOR UPDATE` de la agrupadora, tope 99, nombre único entre las
    activas con 409) y los endpoints `GET`, `POST`, `PATCH /:id`, `DELETE /:id` (desactiva) y
    `POST /:id/reactivar` en `/api/categorias-gasto` (permisos del módulo `categorias_gasto`).
  - La seed de cada negocio incluye las categorías por defecto de spec §5.8, cada una con su
    subcuenta: Alquileres, Sueldos, Servicios básicos, Impuesto régimen simplificado y Otros.
- `asiento` (`BaseInmutableNegocioEntity`; esquema hecho en D5, servicio hecho en D6, §8):
  - `numero` (correlativo `ASIENTO` continuo, decisión 142; `CHECK > 0`), `fecha`,
    `glosa varchar(300)` (la arma el constructor), `tipo` (`AUTOMATICO` | `REVERSION` | `MANUAL`)
    (decisión 35).
  - Una FK compuesta por tipo de documento, que nace con la tabla: `id_compra`, `id_venta`,
    `id_gasto`, `id_ajuste_inventario`. Las devoluciones (versión completa) agregarán su propia FK
    con una migración.
  - `id_asiento_revertido` (FK compuesta a `asiento`).
  - Restricciones:
    ```sql
    -- exactamente un documento, salvo MANUAL, que no tiene ninguno
    CHECK (
      (tipo = 'MANUAL' AND num_nonnulls(id_compra, id_venta, id_gasto, id_ajuste_inventario) = 0)
      OR (tipo <> 'MANUAL' AND num_nonnulls(id_compra, id_venta, id_gasto, id_ajuste_inventario) = 1)
    )
    -- solo la reversión apunta al asiento revertido
    CHECK ((tipo = 'REVERSION') = (id_asiento_revertido IS NOT NULL))
    ```
  - **Un asiento por documento** (decisión 170): `uq_asiento_<doc>_automatico (id_<doc>) WHERE
    tipo = 'AUTOMATICO'`; la venta y su costo van juntos. El asiento de reversión apunta **al
    mismo documento** que el original y además lleva `id_asiento_revertido`;
    `uq_asiento_revertido` (un asiento se revierte una sola vez).
  - `uq_asiento_numero (id_negocio, numero)`, `uq_asiento_negocio` e
    `ix_asiento_fecha (id_negocio, fecha, numero)`: el libro diario (D12).
- `asiento_detalle` (`BaseInmutableNegocioEntity`): `id_asiento` (FK compuesta), `id_cuenta` con
  la FK `(id_cuenta, id_negocio, usa_auxiliar_producto)` → `cuenta` y la copia
  `usa_auxiliar_producto` (decisión 169), `id_producto` (el auxiliar, nullable, FK compuesta),
  `debe`, `haber` (por defecto 0).
  - `ck_asiento_detalle_monto`: `(debe > 0 AND haber = 0) OR (haber > 0 AND debe = 0)`.
  - `ck_asiento_detalle_auxiliar`: `usa_auxiliar_producto = (id_producto IS NOT NULL)`.
  - `ix_asiento_detalle_asiento (id_asiento)` e
    `ix_asiento_detalle_cuenta (id_negocio, id_cuenta, id_producto)` (mayor, auxiliar y cuadre).
    La fecha no se copia en la línea: si D12 la necesita, se agrega con una FK compuesta.
- **Inmutabilidad** (decisiones 18 y 36): trigger `BEFORE UPDATE OR DELETE` con
  `fn_solo_insercion()` (B3) en `asiento` y `asiento_detalle`. Anular un documento y reabrir un
  mes se resuelven con asientos nuevos, nunca editando. Los tests e2e limpian `faro_test` con
  `TRUNCATE … CASCADE` (que no dispara triggers de fila).
- **Cuadre en la base** (decisión 171): constraint trigger diferido `fn_asiento_cuadrado()` en las
  dos tablas: al `COMMIT`, cada asiento tocado tiene al menos 2 líneas y `Σ debe = Σ haber`; si no,
  `P0001` → 500.

### Cierre (D13)
Las dos tablas son `BaseInmutableNegocioEntity` **sin** trigger de solo inserción: no son
contables. El cierre las inserta y la reapertura borra las de ese periodo (§7 Plataforma,
decisión 39).
- `resultado_mensual` (decisión 176): `id_periodo` (FK compuesta,
  `uq_resultado_mensual_periodo`), `criterio_prorrateo varchar(20)` (el usado),
  `gasto_total numeric(14,2)` (G, spec §5.4) y `gasto_sin_asignar` (G de un mes sin ventas;
  `CHECK <= gasto_total`). Los porcentajes de `MANUAL_LINEA` usados van a la bitácora del cierre
  (decisión 175).
- `resultado_mensual_producto`: la foto del estado de resultados por producto al cerrar:
  `id_periodo`, `id_producto`, `id_linea` (la línea **al cerrar**), `unidades`, `venta_neta`,
  `costo_venta`, `perdida_inventario` (pérdidas − sobrantes; puede ser negativa),
  `margen_contribucion` (`CHECK = venta_neta − costo_venta − perdida_inventario`, spec §5.3),
  `gasto_asignado` y `utilidad_neta` (`CHECK = margen_contribucion − gasto_asignado`, spec §5.5).
  `uq_resultado_producto (id_periodo, id_producto)`: ranking (D14) y evolución mensual (D15). Solo
  hay filas de productos con ventas o ajustes en el mes.
- **Hecho en D13** (migración `CierreMensual`; decisiones 216 a 219). Todo vive en `cierre/`
  (`CierreModule`; importa `ContabilidadModule` por `CuadreService`). Además de lo anterior:
  `ix_resultado_producto (id_negocio, id_producto)` y `CHECK` de `unidades >= 0` y
  `gasto_asignado >= 0`.
  - **Prorrateo** (`cierre/utils/prorrateo.ts`, puro): `PORCENTAJE_VENTAS` por VN_i, `UNIDADES` por
    las unidades vendidas, `MANUAL_LINEA` por el % de cada línea (`errorDePorcentajes`, 400 si no
    suman 100) y dentro por VN_i; cada reparto con mayor resto (`repartirPorMayorResto`), así
    `Σ G_i + sin asignar = G` exacto. Sin pesos, G (o la parte de la línea) queda sin asignar
    (decisión 217).
  - **`ResultadoMensualService.calcular(idNegocio, mes, manager)`** (exportado para la vista
    preliminar de D14): el cuadre de D12, las unidades (Σ `venta_detalle.cantidad` de las ventas no
    anuladas del mes), el criterio y los porcentajes vigentes, la línea actual de cada producto y
    el prorrateo; productos = los del cuadre más los que vendieron unidades con VN 0.
  - **`POST /api/cierre/cerrar { mes }`** (`cierre_mensual.cerrar`, 200): solo meses terminados
    (decisión 216), el siguiente a cerrar (218), en el orden de bloqueos de §9 (219); si el cuadre
    no cuadra, 400 con las igualdades que fallan. Guarda la foto, pone el periodo `CERRADO` con
    `fecha_cierre` y `usuario_cierre` y, después del `COMMIT`, la bitácora `CIERRE_MES` (`mes`,
    `criterio`, `gastoTotal`, `gastoSinAsignar` y, con `MANUAL_LINEA`, los `porcentajes`).
    Responde `{ periodo, resumen }`.
  - **`POST /api/cierre/reabrir { mes, motivo }`** (`cierre_mensual.reabrir`, 200): solo el último
    cerrado; borra la foto, deja el periodo `ABIERTO` con `fecha_reapertura`,
    `usuario_reapertura` y `motivo_reapertura` (conserva `fecha_cierre` y `usuario_cierre`) y la
    bitácora `REAPERTURA_MES`.
  - **`GET /api/cierre`** (`cierre_mensual.ver`): los meses desde `fecha_inicio` hasta el actual con
    su estado (`ABIERTO`, `CERRADO` o `SIN_MOVIMIENTOS` si no tiene periodo), quién y cuándo lo cerró
    o reabrió, `cerrable` y `reabrible`. La foto la lee el análisis (D14).

### Análisis (D14)
Solo lectura (sin migración): `analisis/` (`AnalisisModule`; importa `CierreModule`,
`ContabilidadModule` y `PlataformaModule`). `EstadoResultadosService` lo reutiliza D15. Decisiones 220 a 223.
- **`GET /api/analisis/estado-resultados?mes=AAAA-MM`** (`estado_resultados.ver`; por defecto el mes en
  curso; 400 si es futuro o anterior a `fecha_inicio`). Un mes **cerrado** devuelve su foto
  (`estado: CERRADO`, la línea de cada producto **al cerrar**); uno **abierto**, desde `fecha_inicio`
  hasta el actual, el cálculo en vivo (`estado: PRELIMINAR`) con el criterio y los porcentajes vigentes y la
  línea actual. El estado del periodo y la lectura van en el mismo `enLecturaConsistente` (agregado A1).
  Respuesta: `{ mes, estado, criterio, avisos, productos[], lineas[], totales }`, ordenados por línea y
  código. Cada producto: `idProducto`, `codigo`, `nombre`, `idLinea`, `linea`, `unidades`, `ventaNeta`,
  `costoVenta`, `perdidaInventario`, `margenContribucion`, `mcPorcentaje` (`null` sin ventas),
  `gastoAsignado`, `utilidadNeta` y `resultado` (`GANA` si UN > 0, `PIERDE` si < 0, `NEUTRO`). Cada línea:
  la suma de sus productos (+ `cantidadProductos`). `totales`: lo mismo para el negocio más `gastoTotal`,
  `gastoSinAsignar` y `resultadoNegocio` = Σ UN − G sin asignar = Σ MC − G, que se compara con el resultado
  contable del cuadre. `avisos`: textos **sin montos** (prorrateo manual incompleto; el cuadre no cuadra).
- **`GET /api/analisis/ranking?mes&limite`** (`ranking.ver`; `limite` 1 a 50, por defecto 5): con el mismo
  estado, `productos` y `lineas`, cada uno con `gana` (UN > 0, de mayor a menor) y `pierde` (UN < 0, de
  menor a mayor); UN 0 no entra; a igual UN, por código o nombre. Fila: `posicion`, identificación,
  `ventaNeta`, `margenContribucion`, `gastoAsignado`, `utilidadNeta`.
- **`ver_costos`**: sin él se omiten `costoVenta`, `perdidaInventario`, `margenContribucion`, `mcPorcentaje`,
  `utilidadNeta` y `resultadoNegocio` (en productos, líneas, totales y ranking); quedan unidades, VN, G,
  `gastoAsignado`, `gastoSinAsignar` y `resultado`.
- `ResultadoMensualService.calcular(..., { tolerarProrrateoIncompleto })`: la vista preliminar no lanza si
  `MANUAL_LINEA` no suma 100 (G entero sin asignar, `prorrateoIncompleto` con el motivo); el cierre no
  lo pasa y sigue rechazando.

**Dashboard (D15)** (decisiones 224 a 228). `DashboardService` en el mismo módulo; solo lee.
- **`GET /api/analisis/dashboard?hasta=AAAA-MM&meses=N`** (`dashboard.ver`): `{ desde, hasta, meses[] }`, del
  más antiguo al más reciente y sin huecos (un mes sin movimientos va con ceros y `mcPorcentaje: null`).
  Cada mes: `mes`, `estado` (`CERRADO`/`PRELIMINAR`), `avisos`, `regimen` (`codigo`, `nombre`),
  `cambioDeRegimen`, `unidades`, `ventaNeta`, `costoVenta`, `margenContribucion`, `mcPorcentaje`,
  `gastoTotal`, `gastoSinAsignar`, `utilidadNeta` (Σ UN), `resultadoNegocio` (= resultado contable) y
  `variacion` (`ventaNeta`, `margenContribucion` y `resultadoNegocio`, cada una con `absoluta` y
  `porcentaje`, este sobre el valor absoluto del anterior y `null` si el anterior es 0). `variacion` es
  `null` solo en el mes de `fecha_inicio`.
- Todo (estado de cada periodo, cada mes y el historial de régimen) va en **un** `enLecturaConsistente`;
  `EstadoResultadosService.delMes(manager, idNegocio, mes)` calcula cada mes. Un mes más atrás sirve
  solo para la variación del primero y no sale.
- **`ver_costos`**: `CAMPOS_DE_COSTO` omite `costoVenta`, `margenContribucion`, `mcPorcentaje`,
  `utilidadNeta` y `resultadoNegocio` a cualquier profundidad, también en `variacion`; queda la de
  `ventaNeta`.

### Dónde engancharían P+ y la versión completa
- **Sucursales y traspasos (P+)**: todo lleva `id_sucursal`; `traspaso` y su detalle agregarían un
  origen de kardex y de lote (con el `CHECK` de `num_nonnulls` ampliado) y `usuario.id_sucursal`
  (decisión 145).
- **Devoluciones (C)**: `devolucion_venta` y su detalle, `asiento.id_devolucion_venta` y un origen
  de kardex. **Descuentos (C)**: quitar el `CHECK` de `descuento = 0`. **Asientos manuales (C)**:
  `MANUAL` ya está. **Cliente (C)**: `venta.id_cliente` sobre `persona`. **Libro de compras e IVA
  (C)**: `numero_factura` ya existe. **Alertas, proyección y equilibrio (P+)**: leen la foto y
  `existencia`.

## 8. Servicio de asientos (spec §5.8–5.10; hecho en D6)

- **Desglose** (decisiones 172, 173 y 192): `desglosarImpuestos(lineas, tasas)` en
  `contabilidad/utils/impuestos.ts`, puro y con `Decimal`. La base es `bruto − descuento` (el
  impuesto está incluido en el precio). Redondea el IVA y el IT **sobre el total** y los reparte
  entre las líneas **por mayor resto** (`repartirPorMayorResto`): cada línea recibe su valor
  truncado y los centavos que faltan van, de a uno, a las de mayor fracción; a igual fracción, gana
  el orden de la línea. Primero el IVA y después el IT, y se salta la línea a la que un centavo
  dejaría `iva + it > base` (su centavo pasa a la siguiente): el neto nunca es negativo y ninguna
  línea se aparta más de 1 centavo. Las tasas las da `tasasDelDocumento(operacion, regimen,
  conFactura)` desde `regimen_tributario`: la venta usa las dos del régimen; la compra y el gasto,
  IVA solo con factura y nunca IT. D9 a D11 lo usan para llenar el desglose del documento; los
  constructores lo reciben ya hecho.
- **Constructores puros** (`contabilidad/utils/constructores-asiento.ts`):
  `asientoInventarioInicial()`, `asientoCompra()`, `asientoVenta()`, `asientoCostoVenta()`,
  `asientoGasto()`, `asientoAjuste()` (los dos signos; no el `INICIAL`), `unirAsientos()` (venta
  + costo en un asiento, con la glosa de la venta, decisión 170), `invertir()` y `glosaDeReversion()`.
  - Reciben lo mínimo del documento ya calculado (`CompraParaAsiento`, `VentaParaAsiento`, …;
    sin entidades) y devuelven un `AsientoConstruido`
    `{ glosa, lineas: { cuenta: { codigoSistema } | { idCuenta }, idProducto, debe, haber }[] }`
    (`contabilidad/types/asiento.types.ts`) con `Decimal`. El medio de pago `EFECTIVO` va a `CAJA`
    y `BANCO` a `BANCOS`. La glosa se recorta a 300 caracteres.
  - Los totales de la cabecera dan el lado de caja e impuestos y las líneas del documento el lado
    con producto: un documento que no cuadra con sus líneas da un asiento descuadrado (500).
  - Venta: Caja/Bancos `total_bruto − total_descuento` e IT [p] al debe; Ventas [p] `neto + it`,
    débito fiscal e IT por pagar al haber, así `Ventas[i] − IT[i] = neto_i` (spec §5.10).
  - Sin acceso a base de datos ni a Nest: funciones puras.
  - Las líneas en cero se omiten; las de cuentas con auxiliar van una por línea del documento y
    las demás, sumadas. **Un documento de valor cero da un asiento sin líneas** (decisión 191).
  - Unit tests con cada fila de spec §5.9 como caso (monto 100, costo 60), casos con centavos,
    mayor resto con muchas líneas chicas, un test de propiedades con semilla y una guarda que falla
    si aparece un código contable.
- **`AsientoService.registrar(manager, { origen, fecha, construido })`**
  (`contabilidad/services/asiento.service.ts`, exportado por `ContabilidadModule`) recibe el
  `EntityManager` de quien lo llama, toma el negocio del contexto y:
  1. asegura el periodo de la fecha (`PeriodoService.asegurarAbierto`; en un documento repite
     bloqueos que la transacción ya tiene);
  2. si el construido **no tiene líneas**, devuelve `null` y no inserta nada (decisión 191);
  3. valida el asiento construido (`validarAsientoConstruido`, `contabilidad/utils/reglas-asiento.ts`):
     al menos 2 líneas, un solo lado por línea, montos `> 0` con escala ≤ 2 y Σ debe = Σ haber
     (con `Decimal`, exacto); si no, `AsientoDescuadradoError`;
  4. resuelve las cuentas por `codigo_sistema` (o `id_cuenta` para gastos) dentro del negocio, en
     una consulta, solo activas y **sin hijas** (no se asienta en la agrupadora `5.2.1`);
  5. valida que haya producto **si y solo si** la cuenta usa auxiliar;
  6. toma el correlativo `ASIENTO` e inserta asiento y detalle con `save(repositorio.create(...))`
     (el subscriber pone `id_negocio` y `usuario_registro`, decisión 188).

  Si algo falla, lanza error y la transacción revierte todo, documento incluido. Un descuadre
  lanza `AsientoDescuadradoError`, y una cuenta que falta o un auxiliar mal puesto, un `Error`
  (→ 500, §10: son bugs del documento); la base repite el cuadre al `COMMIT` (decisión 171).
- **`AsientoService.revertir(manager, { idAsiento, fecha, glosa? })`**, con el orden de bloqueos de
  §9 (decisión 193):
  1. lee el original **sin bloqueo** (sus columnas no cambian nunca; 404 si es de otro negocio) y
     rechaza una `REVERSION` (409);
  2. valida la `fecha` de la anulación (§7 Inventario, decisión 55, `errorDeFechaReversion`): no
     anterior a la del original y en el mismo mes (si no, 400). Para un gasto es la del original;
  3. `asegurarAbierto(fecha)`: negocio y periodo `FOR SHARE` (400 si el mes está cerrado);
  4. bloquea el original (`FOR UPDATE`), en el lugar del paso 5 de §9;
  5. con la fila bloqueada, 409 si ya tiene reversión (la última barrera es `uq_asiento_revertido`);
  6. inserta el asiento inverso (debe ↔ haber, con la cuenta, la copia del auxiliar y el producto
     del original) con `tipo = REVERSION`, el mismo documento, `id_asiento_revertido`, su
     correlativo y la glosa `Reversión del asiento N° X · <glosa original>`.
- **`AsientoService.delDocumento(manager, origen)`** devuelve el asiento `AUTOMATICO` del
  documento, sin bloqueo, para que la anulación sepa qué revertir, o `null` si no tiene (valor
  cero, decisión 191). **Regla para D8 a D11**: al anular, un `null` no debe esconder un bug; el
  servicio del documento vuelve a armar su construido desde el documento y, si tiene líneas, lanza
  un `Error` (500).
- **Control de cuadre (spec §5.10)**: consultas SQL en `contabilidad/services/cuadre.service.ts`
  (D12) que reciben `idNegocio` y periodo. El stock valorado de un mes pasado sale de la última
  fila del kardex con `fecha <=` fin de mes, por producto y sucursal. Las usan el cierre de mes
  (si no cuadra, no cierra) y la vista de contabilidad.
  - **Hecho en D12** (decisiones 213 a 215). `CuadreService.delMes(idNegocio, mes, manager?)`
    (exportado por `ContabilidadModule`; D13 lo llama en su transacción con el negocio del
    contexto) lee las sumas con SQL y `armarCuadre` (`contabilidad/utils/cuadre.ts`, puro) arma:
    - por producto, de los movimientos del mes en las cuentas con auxiliar: `ventas`, `it`,
      `ventaNeta` (VN = Ventas − IT), `costoVenta`, `perdidas`, `sobrantes`, `perdidaInventario` y
      `margenContribucion` (spec §5.3); solo los productos con algún movimiento de resultados;
    - `gastos` (G = Σ subcuentas de `5.2.1`; el IT no suma) y `resultadoContable` (ingresos −
      costos − gastos);
    - las igualdades: **inventario** (Σ Inventario[i] = cuenta = kardex al fin del mes, con
      `diferencias` de todos los productos con saldo en cualquier lado, A1), **ventas** (Σ
      Ventas[i] = cuenta, del mes) y **resultado** (Σ MC_i − G = resultado contable, decisión 213);
      `cuadra` si se cumplen las tres.
  - `ContabilidadModule` no importa `InventarioModule` (sería un ciclo): el kardex se lee con SQL.
  - Rutas (solo `ver`, sin `ver_costos`; el Empleado no las tiene): `GET /api/contabilidad/cuadre?mes`
    (`cuadre.ver`), `GET /api/contabilidad/plan-cuentas` (`plan_cuentas.ver`; con `esAgrupadora`),
    `GET /api/contabilidad/diario?mes&tipo` (`libro_diario.ver`; paginado por asiento en orden
    `(fecha, numero)`, cada uno con `documento { tipo, id, numero }`, `asientoRevertido` y sus
    líneas, y `resumen` del mes) y `GET /api/contabilidad/mayor?idCuenta&idProducto&desde&hasta`
    (`libro_mayor.ver`; `saldoAnterior`, cada movimiento con su `saldo` acumulado según la
    naturaleza, calculado con una ventana en SQL, y `totales { debe, haber, saldoFinal }`; las
    cuentas de resultados reinician el 1 de enero, decisión 214; `idProducto` solo en una cuenta
    con auxiliar, 400). El mes de una consulta: ni futuro ni anterior al de `fecha_inicio` (400).
    Toda consulta toma el `idNegocio` del contexto.

## 9. Transacciones

- **Un solo patrón**: `dataSource.transaction(async (manager) => …)`. No se usa
  `createQueryRunner` (SIAP mezcla los dos) (decisión 31).
- Los servicios que participan en una transacción reciben `manager` como **primer parámetro** y
  no abren otra.
- Orden fijo de bloqueos y pasos dentro de una operación (evita deadlocks):
  0. Leer la fila del **negocio** con `FOR SHARE` (`pessimistic_read`, decisión 190; lo hace
     `asegurarAbierto`). El cambio de régimen la bloquea con `FOR UPDATE`: espera a los documentos en
     curso, y un documento que llega durante el cambio espera y lee el régimen nuevo. Los documentos
     no se bloquean entre sí (`FOR SHARE` es compatible consigo mismo).
  1. Asegurar el `periodo` de la fecha (crearlo `ABIERTO` con `INSERT … ON CONFLICT DO NOTHING`
     si es un mes nuevo, §7 Plataforma), validar la fecha y bloquear la fila en modo compartido
     (`pessimistic_read`). El cierre y la reapertura de mes la bloquean en modo exclusivo
     (`pessimistic_write`). **Los meses se toman en orden ascendente** (decisión 219): el cierre de M
     toma M−1 `FOR SHARE` (y comprueba que esté cerrado) y después M `FOR UPDATE`; la reapertura de
     M toma M `FOR UPDATE` y, ya bloqueado, mira que M+1 no esté cerrado. El cierre calcula el
     resultado (y el cuadre) **después** del `FOR UPDATE` de M, con el mismo `manager`: ningún
     documento del mes entra entre una consulta y otra.
     Las lecturas de varias sentencias sin bloqueo (la vista del cuadre, el diario y el mayor) van en
     `REPEATABLE READ` de solo lectura (`enLecturaConsistente`, D13).
  2. Bloquear las `existencia` involucradas con `pessimistic_write`, **ordenadas por
     `id_producto`**, después sus `producto` con `pessimistic_read` (400 si uno está desactivado:
     `DELETE` de un producto lo toma `FOR UPDATE`, así se esperan, decisión 198) y validar la regla
     de orden de fechas (§7 Inventario) y el stock (`InventarioService.bloquearExistencias`). Los
     `lote` no se bloquean aparte: los protege su existencia.
  3. Tomar el correlativo del documento (`upsert` que bloquea la fila, decisión 142) y guardar
     el documento.
  4. Registrar el kardex (y lotes en PEPS) y actualizar `existencia`.
  5. Registrar el asiento (que toma su propio correlativo). Al anular, `AsientoService.revertir`
     bloquea aquí el asiento original (`FOR UPDATE`), después del negocio y el periodo (decisión 193).
- Anular = mismos pasos: leer la cabecera sin bloqueo (para su fecha), `asegurarAbierto` con la
  fecha original (la anulación queda en su mismo mes, así que es el mismo periodo), **bloquear la
  cabecera** (`FOR UPDATE`; si ya está anulada, 400: dos anulaciones a la vez se ponen en fila, D8),
  `InventarioService.bloquearParaAnular` (bloquea y calcula la
  fecha de la anulación, decisión 55), marcar anulado (`anularRegistro(manager, …)`),
  `revertirMovimientos` con los mismos costos y esa fecha, y `AsientoService.revertir()` con la
  misma fecha. `fecha_anulacion` es la hora real del
  servidor (dato técnico, §13), distinta de la fecha de negocio de la anulación.

## 10. Manejo de errores

- **Nº de solicitud** (decisión 114, B9; SPEC-44 D5 de SIAP-Dev):
  - `idSolicitudMiddleware` (`common/middleware/`, con `app.use()` en `configurarApp`, antes del
    ruteo) asigna un `randomUUID()` a cada pedido.
  - Lo devuelve en la cabecera **`X-Request-Id`** de **toda** respuesta, expuesta por CORS con
    `exposedHeaders`. Nunca se toma del cliente.
  - El contexto del request (`RequestContextService`) lo lleva como `idSolicitud`, y va también
    a `bitacora.id_solicitud`.
- **Filtro global de excepciones** (`APP_FILTER` en `common.module.ts`,
  `common/filters/excepciones.filter.ts`, `@Catch()`). Reemplaza el "todo es 400" de
  `handleServiceError()` de SIAP (decisiones 32 y 114) y arma un **cuerpo único** para todo
  error (`ErrorApiDto` en Swagger):

  ```json
  { "statusCode": 409, "message": "Ya existe un registro con esos datos.", "error": "Conflict",
    "idSolicitud": "0f8fad5b-d9cb-469f-a165-70867728950e", "metodo": "POST", "ruta": "/api/usuarios" }
  ```

  | Origen | `statusCode` y `message` |
  |---|---|
  | `HttpException` | su estado y su respuesta (texto u objeto; `message` es un arreglo si viene del `ValidationPipe`), incluido el 503 de `/api/salud` |
  | Postgres 23505 (único) | 409, "Ya existe un registro con esos datos." |
  | Postgres 23503 (FK) | 409, "El registro está relacionado con otros datos o referencia uno que no existe." |
  | Postgres 23514 (CHECK) | 400, "Los datos no cumplen una regla de validación." |
  | `AsientoDescuadradoError`, `NegocioIncorrectoError`, los triggers de integridad (`23001` de solo inserción y solo anulación, `P0001` del cuadre diferido) y el resto | 500, "Error interno del servidor. Informe el Nº de solicitud al administrador." (`MENSAJE_ERROR_INTERNO`) |

  - `ruta` es la URL **sin el texto de consulta**.
  - La respuesta **nunca** trae la restricción, la tabla ni el detalle de Postgres: van al
    `Logger`, con el prefijo `[idSolicitud] MÉTODO ruta`. Un 409 o un 400 de Postgres va como
    `warn`, con `describirViolacion` (tabla, restricción y detalle); un 500, como `error` con el
    stack.
  - Un servicio que quiera un mensaje propio ("Ya existe un producto con ese código") valida
    antes y lanza `ConflictException`.
  - Si la respuesta ya salió (`headersSent`), no escribe otra.
- **Bitácora de actividad** (decisión 115, B9; `bitacora_actividad`):
  - El filtro es **el único que registra los errores**: todo estado ≥ 400 de cualquier método,
    también los 401 y 403 de los guards y el 404 de una ruta que no existe. Los errores sin
    sesión quedan con usuario y negocio nulos (decisión 120).
  - `ContextoRequestInterceptor` registra las **escrituras exitosas** (`POST`, `PUT`, `PATCH`,
    `DELETE`) al `finish` de la respuesta, con su estado real (201, 204).
  - Ambos llaman a `ActividadService.registrar` (`common/actividad/`), un `insert` **sin
    esperar**: si falla, va al log con el Nº y la respuesta no cambia.
  - Se guarda: usuario y negocio del token, método, ruta sin consulta, módulo y opción que pidió
    `@RequierePermiso` (`request.permisoVerificado`, que `PermisoGuard` deja también al
    rechazar), estado HTTP, IP (decisión 51) y Nº. **Nunca** el cuerpo ni las cabeceras.
  - Los `GET` exitosos no se registran.
  - Consulta del dueño: `GET /api/bitacora/actividad` (§11).
- Las reglas de negocio lanzan `BadRequestException` (400) con un mensaje en español ("No hay
  stock suficiente de …", "El mes 2026-09 está cerrado").
- Un asiento que no cuadra es un **bug**, no un error del usuario: 500.
- `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`, como SIAP.
- **Envío repetido** (decisión 119, D10; el de SIAP-Dev): un `POST` con `claveEnvio` que ya se
  guardó responde **200** (no 201) con lo guardado, y no es un error. El servicio lo marca con
  `comoRepetido` (`common/utils/envio-repetido.util.ts`, un símbolo no enumerable que no viaja en el
  JSON) y `EnvioRepetidoInterceptor` (`common/interceptors/`, con `@UseInterceptors` en el método)
  cambia el estado. Una clave de otro usuario o de otro tipo de documento es un 400. Venta, compra y
  gasto (decisión 212) registran con `registrarConClave` (`common/utils/envio-con-clave.ts`), que
  busca la clave antes de validar y la relee si el registro falla (decisión 209).
- **Frontend** (F2, decisiones 116, 123 y 124):
  - `leerErrorApi` (`core/utils/aviso.util.ts`) lee `message` (texto o arreglo), el Nº de la
    cabecera o del cuerpo, `metodo` y `ruta` (`ApiError`, `core/models/http/`); un `status 0` es
    "Sin conexión con el servidor".
  - `AvisoService` (`core/services/sistema/`) es el único punto de entrada de los avisos:
    `exito`, `info`, `advertencia`, `error(texto, titulo?)`, `errorApi(error, operacion?)`. Los
    apila (máx. 5) en un CDK Overlay con `AvisosComponent` (`provideAvisos()` en `app.config.ts`):
    éxito e info 5 s, advertencia 8 s, error fijo hasta cerrarlo, pausa con el mouse encima o el
    foco dentro, un aviso idéntico en 2 s no se repite. El error muestra el Nº corto (8
    caracteres) y "Copiar", que arma un texto que empieza con "FARO — " con usuario y negocio.
  - El interceptor de sesión cierra la sesión ante un 401 de la API, salvo `/auth/login` y
    `/auth/2fa/*` (decisión 123): avisa primero y lleva a `/login?volverA=<pantalla>` si la
    pantalla es interna.

## 11. Auth y permisos (decisión 22)

- `POST /api/auth/login` (público; B4, con 2FA desde B5). Respuesta: **unión discriminada por
  `estado`** (Swagger `oneOf` + `discriminator`; decisión 95). Con `estado: "OK"`, la sesión:
  ```json
  {
    "estado": "OK",
    "token": "…",
    "usuario": {
      "id": 1, "nombre": "…", "debeCambiarClave": false,
      "negocio": { "id": 1, "nombre": "…" }, "rol": "Dueño"
    },
    "menu": [ … ],
    "permisos": [ { "modulo": "…", "opcion": "…" } ]
  }
  ```
  Credenciales malas, usuario desactivado, cuenta bloqueada o negocio suspendido → **401** con el
  mismo cuerpo, "Credenciales inválidas" (SIAP responde 400). Para el admin de plataforma,
  `negocio` es `null`. Se diseña desde cero, sin los campos heredados de SIAP. `rol` es el
  nombre del rol ("Dueño", "Empleado", uno propio o "Administrador de plataforma"), `menu` el árbol
  del rol y `permisos` la lista `{ modulo, opcion }` de sus permisos activos (B6; decisiones 91
  y 99). El login no distingue
  mayúsculas en el usuario (índice `lower(usuario)`) y siempre corre `bcrypt.compare` (contra un
  hash ficticio si el usuario no existe), para que el tiempo no revele qué cuentas existen.
  - `usuario.nombre` sale de `nombreCompleto(persona)` (decisión 43).
  - La respuesta incluye `usuario.debeCambiarClave` (decisión 48).
  - **2FA** (P, decisiones 50, 94 a 98; B5). Con la clave correcta y el negocio activo:
    `totp_activo = true` → `{ "estado": "VERIFICAR_2FA", "tokenTemporal": "…" }`; sin 2FA activa
    y obligatoria (**admin de plataforma**, `id_negocio` nulo) →
    `{ "estado": "CONFIGURAR_2FA", "tokenTemporal": "…" }`; si no, `OK`. Sin sesión ni datos del
    usuario. El **token temporal** es un JWT de 5 min con `{ idUsuario, versionSesion,
    proposito: '2fa' }`; el guard lo acepta **solo** en las rutas `@SoloTokenTemporal2fa()`
    (`POST /api/auth/2fa/configurar` y `/verificar`), que a su vez rechazan el de sesión.
    Ninguna recibe `idUsuario`: sale del token (`@Usuario2fa()`). Con 2FA pendiente, la clave
    correcta **no** reinicia `intentos_fallidos` (se reinicia al pasar el segundo factor) y la
    bitácora registra `LOGIN_2FA_PENDIENTE`. La 2FA va antes del cambio de clave forzado: el
    guard no exige `debe_cambiar_clave` con el token temporal.
  - `POST /api/auth/2fa/configurar` (sin body; 409 si `totp_activo = true`): genera un secreto
    de 20 bytes, lo guarda **cifrado** como pendiente y responde
    `{ "qr": "data:image/png;base64,…", "uri": "otpauth://totp/FARO:<usuario>?secret=…&issuer=FARO",
    "claveManual": "ABCD EFGH …" }`. Repetirlo reemplaza el secreto pendiente. El secreto nunca
    vuelve desde el cliente. Bitácora `CONFIGURAR_2FA`.
  - `POST /api/auth/2fa/verificar` `{ "codigo": "123456" | "ABCDE-FGHIJ" }`: TOTP de 6 dígitos
    (SHA-1, 30 s, ±1 paso; un paso `<= totp_ultimo_paso` se rechaza con un `UPDATE` atómico) o
    un código de respaldo (solo con la 2FA activa; un solo uso, atómico). Responde la sesión
    (`OK`). El **primer** código con la 2FA pendiente la activa en una transacción: sube
    `version_sesion` (el token temporal usado deja de servir), reemplaza los códigos y agrega
    `codigosRespaldo` (10, se muestran una sola vez). Fallo → **401** "Credenciales inválidas",
    suma en `intentos_fallidos` y `VERIFICACION_2FA_FALLIDA` con `detalle.motivo`
    (`CODIGO_INCORRECTO`, `CODIGO_REUSADO`, `SIN_CONFIGURAR`, `BLOQUEADO`). Éxito → `LOGIN_OK`
    con `detalle.metodo` (`TOTP` | `RESPALDO`, con `restantes`) o `ACTIVACION_2FA`.
  - TOTP siempre con la **hora real** (decisión 61); otplib en `seguridad/utils/totp.ts`.
  - La 2FA opcional del dueño (activar, desactivar con clave + código, regenerar códigos) llegó
    con B7 (más abajo) y "restablecer 2FA" llega con D16 (decisión 97).
  - **Bloqueo temporal** (decisión 53): fallos de clave y de código suman en
    `intentos_fallidos`; con 5 seguidos, `bloqueado_hasta = ahora + 15 min`. El mensaje es
    siempre "Credenciales inválidas"; el motivo real va a la bitácora. El dueño (para sus
    empleados) y el admin de plataforma pueden desbloquear antes. El fallo se suma con un solo
    `UPDATE … RETURNING` (atómico ante peticiones en paralelo) y con la hora de la base; al
    bloquear, el contador vuelve a 0. Durante el bloqueo los fallos no suman ni lo alargan, y
    una sesión ya abierta sigue (el bloqueo frena el próximo login, no revoca).
  - Diseño revisado contra la rama `dev` de CONTROLADOR; ver las fallas que se evitan en
    `base-desde-siap.md`, "Referencias de CONTROLADOR".
  - Todo login, correcto o fallido, se registra en `bitacora` (decisión 51) con
    `BitacoraService.registrarAcceso` (decisión 88): `LOGIN_OK`, `LOGIN_FALLIDO` con
    `detalle.motivo` (`USUARIO_INEXISTENTE`, `BLOQUEADO`, `CLAVE_INCORRECTA`,
    `NEGOCIO_SUSPENDIDO`) y `BLOQUEO_CUENTA`. Nunca la clave ni el token (decisión 93), ni
    el secreto TOTP, la `uri` o un código (B5).
- `POST /api/auth/cambiar-clave` (B4, decisión 89): `{ claveActual, claveNueva }`, con el
  usuario del **token** (no de la ruta). La nueva cumple `errorDeClave()` y es distinta de la
  actual. Clave actual incorrecta → 400 y suma intento (`CAMBIO_CLAVE_FALLIDO`; al 5.º,
  `BLOQUEO_CUENTA`); con la cuenta bloqueada, 429. Guarda con `save()`, quita
  `debe_cambiar_clave`, sube `version_sesion` y responde como el login, con un token nuevo.
- JWT de 12 h firmado con `JWT_SECRET` (HS256, y solo HS256 al verificar: RFC 8725 §3.1);
  payload `{ idUsuario, idNegocio, versionSesion }`. Contraseñas con bcrypt. `@Publico()` marca
  las rutas sin token, como SIAP.
  - **`version_sesion`** (decisión 87): el guard rechaza un token con otra versión. Sube al
    cambiar la clave (B4), al restablecerla (B7) y al activar o desactivar la 2FA (B5): así se
    cierran las demás sesiones. No sube al desbloquear ni al desactivar al usuario.
  - Un token con `proposito` (el temporal de la 2FA, B5) no sirve como sesión.
- Guards globales, en `seguridad/` (`common/` no importa de `seguridad/`;
  `docs/base-desde-siap.md`):
  - `JwtAuthGuard` (`seguridad/auth/guards/`, `APP_GUARD` en `AuthModule`): en una ruta
    `@Publico()` no lee el token. En las demás, firma y vigencia y, con una consulta por
    request (`usuario` ⨝ `negocio` por PK), estado del usuario y del negocio (§6), que el
    `idNegocio` del token sea el del usuario y `version_sesion`: si algo falla, 401. Si
    `debe_cambiar_clave` es `true`, responde **403** a toda ruta salvo las marcadas con
    `@PermitidoConClaveTemporal()` (solo el cambio de clave; no hay ruta de cierre de sesión: el
    frontend borra el token).
  - `PermisoGuard` (`seguridad/permiso/guards/`, `APP_GUARD` **después** de `JwtAuthGuard`, en
    `AuthModule`): **denegar por defecto** (decisión 99). `@Publico()` pasa;
    `@RequierePermiso(modulo, opcion)` consulta en cada request si el rol tiene el permiso
    activo (si no, **403** «No tiene permiso para esta operación.»); `@SoloAutenticado()`
    (acciones de la propia cuenta: cambiar la clave, la 2FA, `GET /auth/sesion`) pasa con
    cualquier sesión válida; una ruta **sin ninguna** de las tres marcas responde 403 y deja un
    `error` en el log. `src/rutas-con-permiso.spec.ts` recorre todos los `*.controller.ts` y
    falla en `npm test` si alguna ruta no declara su acceso. El rol sale de la fila de
    `usuario` que el guard JWT ya lee (`request.rolActual`), no del token.
- **Contraseñas** (decisión 48): el dueño escribe una clave temporal (mínimo 8 caracteres) al
  crear un empleado. El dueño restablece la de sus empleados y el admin de plataforma la del
  dueño; ambas acciones dejan `debe_cambiar_clave = true`. Sin recuperación por correo en la
  preliminar.
- **Permisos validados en el backend** (decisión 38):
  `@RequierePermiso('<módulo>', '<opción>')` en cada controlador o ruta, leyendo el esquema de
  módulos, opciones y roles portado de SIAP. El guard del frontend solo oculta menú y rutas.
  - **`ver_costos`** (decisión 49): sin ese permiso, el backend **omite** de las respuestas
    costo, margen y valor de inventario. No basta con ocultarlos en el frontend.
  - **Omisión de costos** (decisión 100): `@OmitirSinVerCostos(modulo, [campos])` quita esas
    claves de la respuesta, a cualquier profundidad, si el rol no tiene `ver_costos` en ese
    módulo; sin rol conocido las quita.
  - Roles por negocio y Dueño fijo (decisión 44). Pantalla de permisos en matriz módulos ×
    opciones (decisión 45).
  - **Rutas de roles** (B6; módulo `roles`): `GET /api/roles`; `POST /api/roles` (nace sin
    permisos); `PATCH /api/roles/:id` (nombre y descripción); `DELETE /api/roles/:id` (baja
    lógica; 409 con usuarios activos); `GET /api/roles/:id/permisos` (la matriz: módulos del
    ámbito NEGOCIO con sus opciones válidas y `activo`); `PUT /api/roles/:id/permisos`
    `{ permisos: [{ modulo, opcion }] }`, el conjunto **completo** de pares activos. Un rol de
    otro negocio o el de plataforma responde 404; el rol fijo (Dueño), 409; un par inexistente,
    400. **Anti-escalada**: el editor solo cambia pares que su propio rol tiene activos (403 con
    la lista) y no edita su propio rol (409). El `PUT` es una transacción, serializa las
    ediciones del mismo rol y registra en `bitacora` `CAMBIO_PERMISOS` con solo el diff
    (`activados`, `desactivados`); también `ROL_CREADO`, `ROL_ACTUALIZADO` y `ROL_ELIMINADO`.
  - `GET /api/auth/sesion` (`@SoloAutenticado`): `{ usuario, menu, permisos }` de ahora, sin
    token nuevo, para refrescar el menú sin volver a entrar. El **menú** (`ItemMenu`:
    `codigo`, `nombre`, `route`, `icono`, `hijos?`) tiene los módulos con `ver`, agrupados, y un
    grupo sin módulos visibles no aparece.
  - **Usuarios del negocio** (B7; módulo `usuarios`, decisión 102): `GET /api/usuarios`
    (`?estado=ACTIVOS|INACTIVOS|TODOS`) y `GET :id` (`ver`); `POST` (`crear`) con
    `{ idPersona | persona, usuario, claveTemporal, idRolUsuario }` (la persona nueva se crea en la
    misma transacción; deja `debe_cambiar_clave`); `PATCH :id` (`editar`) cambia el rol y los
    datos de contacto de la persona; `POST :id/restablecer-clave` `{ claveTemporal }` y
    `POST :id/desbloquear` (`editar`, 204); `DELETE :id` (`eliminar`, baja lógica, 204).
    `GET /api/personas?q=` (`usuarios.crear`, máx. 20, con `tieneUsuario`). La salida nunca lleva
    la clave ni el secreto TOTP. **Jerarquía**: nadie actúa sobre su propia fila (409) ni sobre el
    Dueño (409); el rol fijo no se asigna; el editor debe cubrir (tener todos los permisos de) el
    rol actual del usuario y el rol que asigna (403 con los pares que le faltan). Un login ya
    tomado, aquí o en otro negocio, responde igual: «Ese nombre de usuario no está disponible.»
    (decisión 105). Eventos: `USUARIO_CREADO`, `USUARIO_ACTUALIZADO`, `USUARIO_DESACTIVADO`,
    `CLAVE_RESTABLECIDA` (restablecer sube `version_sesion`, deja `debe_cambiar_clave` y limpia el
    bloqueo) y `USUARIO_DESBLOQUEADO` (no sube `version_sesion`), con `detalle.actor`.
  - **Bitácora del negocio** (B7; módulo `bitacora`, decisión 104): `GET /api/bitacora` con
    `idUsuario`, `evento`, `desde`, `hasta` (`AAAA-MM-DD` inclusivos en `America/La_Paz`), `pagina`
    y `tamano` (50; máx. 100) → `{ items, total, pagina, tamano }`, del más reciente al más antiguo;
    `GET /api/bitacora/eventos`. Solo el negocio de la sesión; sin `user_agent`. Cada fila
    guarda desde B9 el `id_solicitud` del pedido que la produjo (columna nueva, nula en las
    anteriores).
  - **Bitácora de actividad del negocio** (B9, decisiones 115 y 120; mismo permiso
    `bitacora.ver`): `GET /api/bitacora/actividad` con `idUsuario`, `modulo` (código de
    `MODULOS`), `desde`, `hasta`, `idSolicitud` (completo o desde 8 caracteres, solo hexadecimal
    y guiones; `^[0-9a-f-]{8,36}$` tras pasar a minúsculas), `pagina` y `tamano` →
    `{ items, total, pagina, tamano }`. Cada ítem trae
    `{ id, fecha, usuario: { id, nombre } | null, metodo, ruta, modulo, opcion, estadoHttp, ip,
    idSolicitud }`, del más reciente al más antiguo. Solo el negocio de la sesión (403 sin
    negocio); las filas sin negocio (plataforma o sin sesión) las lee D16. Qué se registra: §10.
  - **2FA del dueño con sesión** (B7, decisión 103; `@SoloAutenticado` y rol fijo en el servicio):
    `GET /api/cuenta/2fa` → `{ activo, codigosRespaldoRestantes }`; `POST configurar` `{ clave }` →
    `{ qr, uri, claveManual }`; `POST activar` `{ codigo }` → la sesión nueva (la versión sube) +
    `codigosRespaldo`; `POST desactivar` y `POST codigos-respaldo` `{ clave, codigo }` (TOTP o de
    respaldo); desactivar devuelve la sesión nueva, regenerar los 10 códigos nuevos. Un fallo
    responde 400 y suma al bloqueo; 429 con la cuenta bloqueada; 403 al admin y a los empleados.
    Eventos: `ACTIVACION_2FA`, `DESACTIVACION_2FA`, `CODIGOS_RESPALDO_REGENERADOS`.
- **Sesión en el frontend** (decisión 47): token en `localStorage`; "Cerrar sesión" siempre
  visible en el header; cerrar sesión en una pestaña la cierra en todas (evento `storage`); un
  401 limpia el almacenamiento. Hecho en F2:
  - `SessionService` guarda token, usuario, menú y permisos en **una sola clave**
    `faro.sesion` (decisión 122) y los expone como señales; `puedeVer`, `puedeCrear`, … reciben
    el código del módulo (`MODULOS`, copia del backend; decisión 121). Si otra pestaña entra con
    otro usuario, esta recarga la sesión y vuelve a `/`.
  - `AuthService`: `login` (unión por `estado`), `configurar2fa` y `verificar2fa` con el token
    temporal **solo en memoria**, `cambiarClave`, `refrescarSesion` (`GET /auth/sesion`) y
    `cerrarSesion` (decisión 123). El `tokenInterceptor` pone el token solo a la API.
  - **2FA en el login** (F5, decisiones 249 a 251): `LoginComponent` lleva su **propia** señal de paso
    (`clave` | `configurar` | `verificar`) y muestra `Configurar2faComponent` o `Verificar2faComponent` en `/login`,
    sin rutas nuevas. No usa `AuthService.estado2fa()` para decidir: `verificar2fa` lo borra al activar y los códigos de
    respaldo (una sola vez) desaparecerían. `shared/components/qr-enrolamiento` y `codigos-respaldo` son presentacionales
    y los reutiliza F6. El secreto, el QR y los códigos viven solo en señales del componente.
  - **Usuarios** (F6a, decisiones 252 a 254; `/seguridad/usuarios`, módulo `usuarios`): `domains/usuario/` con
    `UsuarioService`, `PersonaService` y tres componentes (lista con `mat-table`, diálogo de alta y edición, diálogo de
    restablecer clave). El alta busca la persona con el `combobox` de F3 (`busquedaExterna`, 300 ms, mínimo 2 letras; la que
    ya tiene usuario sale deshabilitada) o la crea en el mismo formulario. `shared/components/clave-temporal` (escribir,
    «Generar» con `crypto.getRandomValues` y *rejection sampling*, copiar) la reutiliza restablecer. La fila propia, el Dueño
    y los dados de baja no tienen acciones; el backend sigue siendo la autoridad (409 y 403).
  - **Roles y permisos** (F6b, decisiones 255 y 256; `/seguridad/roles` y `/seguridad/roles/:id/permisos`, módulo `roles`):
    `domains/permiso/` con `RolService`, la lista de roles (`mat-table`, alta y edición en un diálogo), y la **matriz**: una fila por
    módulo con encabezado de grupo (el backend ya entrega `grupo` con el nombre y en orden de menú), una columna por opción y una
    casilla solo donde el módulo la admite; se guarda con **un solo** `PUT` del conjunto completo y salir con cambios pide
    confirmación. Solo lectura para el Dueño (fijo), para el rol del propio editor (se compara por nombre: la sesión trae el nombre
    del rol) y sin `roles.editar`; las casillas de pares que el editor no tiene (`SessionService.tieneOpcionModuloSistema`) quedan
    deshabilitadas. El backend sigue decidiendo (403 con los pares, 409).
  - **Bitácora del negocio** (F6c, decisiones 257 y 258; `/seguridad/bitacora`, módulo `bitacora`): `domains/bitacora/` con
    `BitacoraService` y una `mat-table` paginada en el servidor (50 por página, `mat-paginator`), del más reciente al más antiguo; fecha en
    la zona del negocio, evento con **etiqueta en español** (`etiquetas-eventos.ts`, copia a mano de `EVENTOS_BITACORA`: un evento sin etiqueta
    se ve con su código) y cada fila se expande con los datos del evento **siempre como texto** (`detalle.util.ts`). Filtros de usuario (incluye
    a los dados de baja), evento y fechas (`mat-datepicker`, «desde» no puede ser posterior a «hasta»), también en la URL (`?idUsuario=&evento=&desde=&hasta=&pagina=`).
  - **Seguridad de la cuenta** (F6c, decisión 259; `/cuenta/seguridad`, sin módulo de permisos): `domains/cuenta/` con `Cuenta2faService`
    (`/api/cuenta/2fa`) y la pantalla del dueño: activar (contraseña → QR de F5 → primer código → códigos de respaldo una sola vez), desactivar y
    generar códigos nuevos (diálogo de reautenticación con contraseña y código). `activar` y `desactivar` **guardan la sesión nueva antes de
    emitir** (suben `version_sesion`); la entrada «Seguridad de la cuenta» del menú de cuenta sale solo con el rol `Dueño` (`core/constants/roles.ts`), y
    por URL el 403 del backend se explica en la pantalla.
  - **Registro autoservicio** (V1a, decisiones 260 a 262; `/registro`, público, con `redirectGuard`): `domains/registro/` con `RegistroService` y un
    `mat-stepper` lineal (vertical en celular): su negocio (nombre, NIT opcional, valuación y régimen, este último con sus tasas del catálogo
    del sistema, no del frontend), cuándo empieza (selector de **13 meses** calculados con el día de hoy en La Paz), su cuenta (el correo es el usuario;
    contraseña de 8 caracteres y 72 bytes con confirmación) y un resumen. `POST /api/registro` responde 201 **sin sesión**: el frontend abre la sesión
    con `POST /auth/login` y las mismas credenciales, una sola vez; si eso falla **no reintenta el registro** (daría el 409 genérico) y lleva a
    `/login` con el correo en el **`state` de la navegación**, no en la URL (decisión 263). La clave nunca va a la URL, a los avisos, a `console` ni al almacenamiento.
  - **Configuración del negocio** (V1b, decisiones 263 a 266; módulo `negocio`, `/configuracion/negocio`, y `categorias_gasto`,
    `/configuracion/categorias-gasto`; ambas rutas ya salen del menú del backend): `domains/negocio/` con `NegocioService`, `CategoriaGastoService`
    y `RegimenService`, más `CierreService` en `domains/cierre/` (solo `GET /cierre`). La página «Mi negocio» agrupa tres secciones que guardan por
    separado y comparten `cambiosSinEnviarGuard`: **datos** (nombre y NIT; el método de valuación y el mes de inicio solo se ven, decisiones 8 y 59),
    **régimen** (vigente con sus tasas, historial y «Cambiar régimen» con los meses que el backend aceptaría, decisión 161) y **prorrateo** (criterio y,
    con `MANUAL_LINEA`, el porcentaje por línea con suma en vivo en centésimas enteras, decisión 264). Las categorías de gasto se crean, renombran,
    desactivan y reactivan con el texto del backend en los 409. Utilidades comunes de mes (La Paz) en `shared/utils/mes.util.ts`.
  - **Catálogo: líneas y productos** (V2a, decisiones 267 a 269; `/lineas` y `/productos`, módulos `lineas` y `productos`): `domains/catalogo/` con
    `LineaService` y `ProductoService`. Listas paginadas en el servidor (`Pagina<T>` en `core/models/http/`, 50 por página, `MatPaginator`) con búsqueda
    con espera de 300 ms, filtro por línea y conmutador de desactivados. El producto muestra su stock y, solo si el backend los envía (`ver_costos`), el costo
    promedio y el valor. Precio y cantidades son texto con su escala, validados con los formatos del backend. «Desactivar línea» explica el efecto en el
    prorrateo manual. 
  - **Catálogo: proveedores** (V2b, decisiones 270 y 271; `/proveedores`, módulo `proveedores`): `ProveedorService` y la lista paginada con búsqueda por
    documento o nombre. El alta usa el **`PersonaSelectorComponent`** compartido (`shared/components/persona-selector/`, con `PersonaCamposComponent`): buscar una
    persona del negocio (con espera de 300 ms y mínimo de 2 letras; las que ya son proveedor salen deshabilitadas) o crearla en el mismo formulario, natural o
    **jurídica** (razón social, sin apellidos, `permitirJuridica`). Usuarios usa el mismo selector sin `permitirJuridica`. La edición cambia notas, correo y teléfono
    (y la razón social de una empresa); el documento no cambia y el nombre de una persona natural no se edita aquí. `persona-nueva.util` y los tipos de persona
    pasaron a `shared/`.
  - **Inventario: stock y kardex** (V3a, decisiones 272, 273 y 275; `/inventario` y `/inventario/kardex/:idProducto`, módulo `inventario`): `domains/inventario/` con `InventarioService`.
    El stock valorado es una lista paginada con búsqueda, filtro por línea y «Solo bajo el mínimo»; el aviso (`bajoMinimo`) lo calcula el backend y se muestra con ícono y texto. El kardex
    muestra el saldo anterior, los movimientos del rango (por defecto el mes en curso en La Paz, que el backend devuelve) y el saldo tras cada uno; una anulación lleva ícono y texto. Costos, valores y
    saldo valorado solo se pintan si llegan (`inventario.ver_costos`). Las cantidades se ven por la unidad del producto (`cantidadLegible`). «Ajuste N» enlaza al ajuste; compra y venta, como texto hasta V4 y V5.
  - **Inventario: ajustes e inventario inicial** (V3b, decisiones 272, 273 y 275; `/ajustes-inventario`, `/ajustes-inventario/nuevo` y `/ajustes-inventario/:id`, módulo `ajustes_inventario`): `AjusteInventarioService`. La lista es paginada
    y, sin filtros, el backend muestra el mes en curso sin anulados; trae los botones «Nuevo ajuste» y «Cargar inventario inicial» (`?tipo=INICIAL`), ocultos sin `crear`. El formulario (`cambiosSinEnviarGuard`) lleva tipo, fecha,
    motivo y una tabla de líneas con un buscador de producto en el servidor por línea (excluye los ya agregados, tope de 500 líneas); el costo es obligatorio en el inicial, opcional en un sobrante o conteo y no se pide en una salida;
    en el conteo la cantidad es la contada y se muestra el stock actual solo con `inventario.ver`. El inicial muestra la fecha de inicio del negocio (solo con `negocio.ver`) y no tiene fecha editable. Los ajustes no tienen
    `claveEnvio`: «Registrar» se deshabilita mientras envía y, sin respuesta, el formulario se conserva y se avisa que no se sabe si se registró. El 400 del backend va en el aviso y marca las líneas cuyo producto nombra. El
    detalle muestra las líneas con su signo, costos solo si llegan, y «Anular» con motivo (500) y confirmación.
  - **Compras** (V4, decisiones 276 a 278; `/compras`, `/compras/nueva` y `/compras/:id`, módulo `compras`): `domains/compras/` con `CompraService`. La lista es paginada y, sin filtros, el backend muestra
    el mes en curso sin anuladas; filtra por rango, proveedor (solo con `proveedores.ver`) y anuladas, y el total pagado solo se pinta si llega (`compras.ver_costos`, decisión 205). El formulario lleva fecha,
    proveedor opcional, con o sin factura y su número, medio de pago, observación y líneas de **cantidad e importe pagado** con el `BuscadorProductoComponent` compartido (tope de 200 líneas), con un total pagado
    informativo en centavos enteros. Cada formulario trae su `claveEnvio` (UUID), la misma en todo reintento; un 200 es una compra ya guardada y, tras un envío sin respuesta, el formulario queda de solo lectura
    con «Reenviar». El 400 va en el aviso y marca las líneas cuyo producto nombra. El detalle muestra el desglose (precio unitario, importe, IVA, neto y costo) y los totales solo si llegan, y «Anular» con motivo (500).
  - **Punto de venta** (V5, decisiones 279 a 282; `/pos` y `/pos/comprobante/:id`, módulo `pos`): `domains/ventas/` con `PosService`. El POS busca productos en el servidor (300 ms, 2 letras, 20 activos; sin `productos.ver` no
    pide nada) y Enter agrega el producto de código exacto o el único resultado, consultando de inmediato y descartando respuestas viejas (lector de código de barras). El carrito suma 1 al repetir un producto, avisa el stock sin bloquear y
    calcula el total y el vuelto en enteros (`carrito.util.ts`, con el `ROUND_HALF_UP` por línea del backend). Cada venta trae su `claveEnvio` (`nuevaClaveEnvio()`, UUID v4 con `getRandomValues`), la misma en todo reintento; tras un envío sin
    respuesta el carrito queda de solo lectura con «Reenviar», y un 200 va al comprobante. `beforeunload` y `cambiosSinEnviarGuard` protegen un carrito lleno. El comprobante (sin costos, con la leyenda de que no es factura) se imprime con
    estilos `@media print` globales (`styles/_impresion.scss`, ticket de 80 mm).
  - **Ventas** (V6, decisiones 283 y 284; `/ventas`, `/ventas/nueva` y `/ventas/:id`, módulo `ventas`): `VentaService` en `domains/ventas/`. La lista muestra por defecto hoy y sin anuladas, con atajos «Hoy» y «Este mes»,
    rango, empleado (solo con `usuarios.ver`), tipo y anuladas, y el resumen del filtro que trae el backend (cobrado y venta neta, sin anuladas). La venta manual resumida lleva fecha, vendedor (solo con `usuarios.ver`), medio de pago y líneas de
    **cantidad e importe cobrado** con el `BuscadorProductoComponent`, un total cobrado informativo en centavos enteros y avisos de stock sin bloquear; su `claveEnvio` y su reenvío son los de compras (solo lectura tras un envío sin
    respuesta, 200 como guardada). El detalle sirve para el POS y la resumida (IVA, IT y venta neta siempre; costo solo si llega) y anula con motivo (500), con el 400 del backend tal cual.
  - **Gastos** (V7, decisiones 285 a 287; `/gastos`, `/gastos/nuevo`, `/gastos/recurrentes` y `/gastos/:id`, módulo `gastos`): `GastoService` en `domains/gastos/`. La lista muestra por defecto el mes en curso sin anulados, con filtros
    de rango, categoría (solo con `categorias_gasto.ver`), factura, recurrentes y anulados, y el resumen del backend (total pagado, IVA y neto, sin anulados). El alta lleva monto pagado con impuestos, con o sin factura y «Se repite cada mes»; su
    `claveEnvio` y su reenvío son los de compras y ventas. El detalle muestra monto, IVA y neto y anula con motivo. **Copiar del mes anterior** (`/gastos/recurrentes`) lista los recurrentes del mes anterior a una fecha única, deja quitar,
    corregir el monto, poner la factura del mes y cortar la cadena, deshabilita los ya copiados y no lleva `claveEnvio` (idempotente por `uq_gasto_origen`). `MEDIOS_PAGO` y `textoDeFactura` salen de `shared/utils/`.
  - **Contabilidad** (V8, decisiones 288 y 289; `/contabilidad/plan-cuentas`, `/diario`, `/mayor` y `/cuadre`, módulos `plan_cuentas`, `libro_diario`, `libro_mayor` y `cuadre`): `domains/contabilidad/` con `ContabilidadService` y `CuadreService`, todo de solo lectura.
    El plan es una tabla con sangría y buscador. El diario va por mes en orden ascendente y paginado por asiento (con «Ir a lo más reciente»), con el mes, el tipo y la página en la URL. El mayor lleva cuenta, producto auxiliar y rango en la URL y funciona
    por enlace sin `plan_cuentas.ver`. El cuadre muestra el veredicto, las tres igualdades y las diferencias de inventario, y G, el resultado y los valores por producto en un panel cerrado. `SelectorMesComponent` (`shared/components/selector-mes/`,
    tope en el mes actual y piso en el inicio del negocio con `negocio.ver`) y `rango-fechas.util` son comunes; los documentos del asiento se enlazan si el rol puede ver su módulo.
  - **Cierre mensual** (V9, decisiones 290 y 291; `/cierre`, módulo `cierre_mensual`): `domains/cierre/` con `CierreService` (`listar`, `cerrar`, `reabrir`; sin `claveEnvio`, el mes va explícito). La pantalla lista todos los meses con su estado y deja
    «Cerrar» en el mes que toca (con `cierre_mensual.cerrar`; confirmación con el criterio vigente y el enlace al cuadre) y «Reabrir» en el último cerrado (con `reabrir` y motivo). Tras cerrar muestra el resumen del backend; el 400 queda visible con los
    enlaces al cuadre y a «Mi negocio», y ante cualquier error, y sobre todo sin respuesta, la lista se vuelve a pedir. El kardex enlaza su documento según el permiso del módulo.
  - **Estado de resultados y ranking** (V10, decisiones 292 y 293; `/analisis/estado-resultados` y `/analisis/ranking`, módulos `estado_resultados` y `ranking`): `domains/analisis/` con `AnalisisService` (solo `GET`, el mes y el límite como parámetros). El estado de resultados muestra los totales del mes y dos pestañas, «Por línea» y «Por producto» (esta con buscador, filtro por línea y orden en el cliente, comparando montos escalados en `bigint`); el ranking, las cuatro listas (productos y líneas que ganan y que pierden) con 3, 5, 10 o 20 posiciones. Un mes cerrado se marca «Cerrado» y uno abierto «Vista preliminar» con los avisos del backend; las columnas y tarjetas de costo, margen y utilidad se pintan solo si llegan (sin `ver_costos` no llegan y una línea lo explica; `resultado` sí). El mes va en la URL. Cierre mensual enlaza «Ver estado de resultados» en cada mes cerrado y en el resumen del cierre.
  - **Dashboard** (V11, decisiones 294 y 295; `/dashboard`, módulo `dashboard`): `AnalisisService.dashboard(hasta, meses)` y `DashboardComponent`. Tarjetas del último mes contra el anterior (venta neta, margen y resultado, con la variación del backend con signo, ícono y texto), dos gráficos de chart.js (venta neta en barras; margen y resultado en líneas), la marca del cambio de régimen con un plugin propio (sin `chartjs-plugin-annotation`) y una tabla equivalente. `GraficosService` es el único punto que toca chart.js (registra solo lo que se usa; los tests lo sustituyen). Los `number` solo entran en los datos del gráfico; ejes sin números, tooltips y tabla con `moneda` sobre el string. Colores de los tokens `--faro-*` leídos en ejecución. Sin `ver_costos` solo se ve la venta neta. Hasta qué mes y cuántos (3, 7 o 12) van en la URL. El Inicio enlaza al dashboard con `dashboard.ver`.
  - Guards: `authGuard`, `redirectGuard`, `permisoGuard` (lee `data.modulo`; sin él, deniega) y
    `debeCambiarClaveGuard` (`canActivate` y `canActivateChild`), que con `debeCambiarClave`
    solo deja entrar a `/cambiar-contrasena` (decisión 124). Las rutas `/login`,
    `/cambiar-contrasena` y `/acceso-denegado` las registra F4 en `app.routes.ts` (`core/constants/rutas.ts`):
    `/login` con `redirectGuard`; el resto cuelga de `LayoutComponent` (`authGuard`,
    `debeCambiarClaveGuard`) con el comodín «Página no encontrada» (decisiones 148 a 153).
- **Admin de plataforma** (D16, decisiones 229 a 236; spec §4.1, §4.2 y §2). `AdminPlataformaModule`
  (`plataforma/admin/`) es un módulo propio que **no importa ningún módulo comercial** (un unit lee sus
  `import`); el admin no ve datos comerciales. Rutas bajo `/api/plataforma`, todas con `@RequierePermiso`
  (módulos `negocios` y `bitacora_plataforma`, solo del rol de plataforma):
  - `GET /negocios` (`negocios.ver`; filtros `estado`, `q` por nombre o NIT, `pagina`, `tamano`) y
    `GET /negocios/:id`: solo datos de **cuenta** (nombre, NIT, `estado`, `fechaRegistro`, `fechaInicio`,
    `metodoValuacion`, `regimen` vigente, `usuariosActivos` y el `dueno` con `activo`, `bloqueado` y
    `dosFactores`); ningún contador ni monto comercial.
  - `POST /negocios/:id/suspender` `{ motivo }` (obligatorio) y `POST …/activar` `{ motivo? }`
    (`negocios.editar`, 200; 409 si ya está en ese estado). Cambian `negocio.estado`: el guard JWT relee el
    negocio en cada request (los tokens abiertos dan 401) y el login responde el mismo 401 genérico.
  - `POST /negocios/:id/dueno/restablecer-clave` `{ codigo, motivo? }` → `{ claveTemporal }`, **una sola vez**,
    con `Cache-Control: no-store`: la genera el sistema (12 hex) y nunca va a la bitácora, a la actividad ni a
    un log; el dueño debe cambiarla al entrar y sus sesiones mueren. `POST …/dueno/desbloquear` `{ motivo? }`
    (no corta sesiones). `POST …/dueno/restablecer-2fa` `{ codigo, motivo }` (decisión 97: `totp_activo = false`,
    sin secreto ni códigos, `version_sesion + 1`; 409 sin 2FA activa). Las dos con `codigo` piden el **código
    2FA actual del admin** (A1): un fallo da 400, suma al bloqueo del admin y deja `VERIFICACION_2FA_FALLIDA`.
  - `GET /bitacora` (`bitacora_plataforma.ver`; filtros `evento`, `idNegocio`, `desde`, `hasta`): las filas con
    `id_negocio` nulo **y** las acciones del admin (lista cerrada `EVENTOS_DE_ADMIN` con autor de plataforma);
    nunca eventos comerciales ni `user_agent`. Cada fila trae `idNegocio` y `negocio` (su nombre, o `null`; V12).
  - **Frontend** (V12, `domains/plataforma/`): `/plataforma/negocios` y `/plataforma/bitacora`.
  - **Dónde queda el evento**: en la bitácora **del negocio** del dueño, con el admin como autor
    (`BitacoraService.registrarEnNegocio`, que lanza 403 con un negocio en el contexto). Eventos nuevos:
    `NEGOCIO_SUSPENDIDO`, `NEGOCIO_ACTIVADO` y `RESTABLECIMIENTO_2FA`; también `CLAVE_RESTABLECIDA` y
    `USUARIO_DESBLOQUEADO` con `detalle.actor = 'PLATAFORMA'`. El restablecimiento manual de §2 queda solo
    para el **admin** (nadie más puede restablecerle la 2FA).
- **IP del cliente** (bitácora): `request.ip`. Solo con `TRUST_PROXY` configurado (detrás de un
  proxy confiable) se habilita `trust proxy` y se leen `x-forwarded-for` / `x-real-ip`.
- `POST /api/registro` (público) crea en **una sola transacción**: el negocio (con `fecha_inicio`,
  decisión 59) y su sucursal principal, el régimen inicial (`negocio_regimen` desde
  `fecha_inicio`), el plan de cuentas semilla con las categorías de gasto por defecto y sus
  subcuentas 5.2.1.xx (§7), los roles Dueño (fijo) y Empleado con sus permisos, la `persona` y
  el usuario del dueño (su correo como `usuario`), los correlativos y el primer periodo (mes de
  `fecha_inicio`, abierto). El inventario inicial se carga después como ajuste `INICIAL` con
  fecha `fecha_inicio`. **Hecho en D2** (decisiones 158 a 160):
  - Cuerpo `{ negocio: { nombre, nit?, metodoValuacion, regimen, fechaInicio }, dueno: { nombre, paterno?,
    materno?, correo, clave } }`. El correo se normaliza (sin espacios, en minúsculas) y es el login; la clave
    la elige el dueño (`errorDeClave`) y el usuario nace con `debe_cambiar_clave = false`. Sin verificar el
    correo ni activar la 2FA.
  - Responde **201 sin sesión** `{ idNegocio, usuario }`: el dueño entra por `POST /api/auth/login`.
  - **No revela si un correo existe**: un correo repetido (también la carrera de dos registros, `23505` en
    `uq_usuario_login`) da siempre 409 «No se pudo completar el registro con esos datos.»; el motivo va a
    la bitácora de plataforma (`REGISTRO_RECHAZADO`, correo truncado, sin clave). `hashearClave` corre
    **antes** de consultar el correo para que el tiempo de respuesta no lo delate.
  - Bitácora: `NEGOCIO_REGISTRADO` (actor: el dueño, en la bitácora del negocio). Límite por IP: §2.
  - `RegistroService.registrar(datos, { debeCambiarClave })` recibe datos ya validados: el controlador valida
    el DTO y `seed:dueno` lo reutiliza (decisión 163).
- **Datos del negocio** (D1, decisión 144), con el negocio del contexto (403 sin él):
  - `GET /api/negocio` (`negocio.ver`): `idNegocio`, `nombre`, `nit`, `metodoValuacion`,
    `criterioProrrateo`, `fechaInicio` y `regimenVigente` (`codigo`, `nombre`, `factura`,
    `tasaIva`, `tasaIt` como string de 4 decimales y `fechaDesde`), el vigente hoy según `Reloj`.
  - `PATCH /api/negocio` (`negocio.editar`): solo `nombre`, `nit` (5 a 20 dígitos o `null`) y
    `criterioProrrateo`; enviar `metodoValuacion` o `fechaInicio` da 400 (son fijos).
  - `GET /api/regimenes-tributarios` (**público** desde V1a, decisión 260): el catálogo, con las mismas tasas; el formulario de registro
    lo lee antes de tener sesión.
  - **Cambio de régimen** (D2, decisión 161): `POST /api/negocio/regimen` (`negocio.editar`) con
    `{ regimen, fechaDesde }` y `GET /api/negocio/regimenes` (`negocio.ver`, historial del más reciente al
    primero). `fechaDesde` es el día 1 de un mes **abierto**, sin pasar del mes actual, posterior al último
    mes cerrado y al último cambio, y el régimen debe ser distinto del que rige (400); con documentos desde
    esa fecha, 409 (`RegimenService.hayDocumentosDesde`: compras, ventas y gastos, también anulados, decisión 189). Bloquea la fila
    del negocio, **no recalcula** documentos emitidos y deja `CAMBIO_REGIMEN` en la bitácora.

## 12. Tema Material 3 + Tailwind (decisiones 5 y 23)

Paleta **definitiva** (decisión 23, mockup aprobado en A6):

| Token | Color | Significado |
|---|---|---|
| `--faro-primario` | púrpura riqueza `#5B2A91` | utilidad, ganancia, botón principal |
| `--faro-azul` | azul FARO `#0B2F66` | marca, encabezados, navegación |
| `--faro-turquesa` | turquesa `#2FC4B2` | acento de marca (terciario M3) |
| `--faro-perdida` | naranja `#B4320E` | pérdida y alertas (error M3) |

- `mat.theme()` con paletas M3 generadas desde esos colores (decisión 109): primario púrpura,
  **secundario azul FARO**, terciario turquesa y error naranja. Las genera
  `ng generate @angular/material:theme-color` en `styles/_paletas.scss`, que no se edita a mano
  (el comando está en su encabezado). `mat.theme-overrides` fija los roles `primary`,
  `secondary` y `error` en los colores exactos; M3 los dejaría en el tono 40. Solo tema claro.
- Las variables CSS `--faro-*` (`styles/_tokens.scss`) son la **única fuente** de color.
  Tailwind 4 las lee desde `@theme inline` (`styles/tailwind.css`) como `bg-faro-primario`,
  `text-faro-azul`, etc. Con `--color-*: initial`, la paleta por defecto de Tailwind no existe.
  Los componentes no escriben hex.
- Tailwind 4 vía `@tailwindcss/postcss` (`.postcssrc.json`), **sin preflight**:
  `tailwindcss/theme.css` y `utilities.css` en capas, sin `preflight.css`. Va en un CSS sin Sass,
  aparte de `styles.scss`, y solo para layout y espaciado, para no pisar los estilos de Material
  (decisión 5).
- Tipografía única **Manrope** (`Manrope Variable`, autoalojada) en `mat.theme`, el `body` y
  `mat.typography-hierarchy` (`<body class="mat-typography">`).
  - Cifras con la clase `.cifra` (`tabular-nums`). Su regla iguala la especificidad de
    `.mat-typography .mat-*`, porque el atajo `font` de esas clases reinicia
    `font-variant-numeric`.
  - Clases `.ganancia` y `.perdida` para el color.
- Íconos: Material Symbols Outlined autoalojados, fuente por defecto de `mat-icon`
  (`MAT_ICON_DEFAULT_OPTIONS`); basta con `<mat-icon>point_of_sale</mat-icon>`.
- Locale: `LOCALE_ID` `es-BO`; datepickers con `DateFnsAdapter`, `es` de date-fns y
  `dd/MM/yyyy` (`FORMATOS_FECHA` en `app.config.ts`; decisión 110).
- Pipe `moneda`: `"Bs 40.740,00"`, locale `es-BO`, recibe el string de la API. Con `conSigno`
  muestra `+` / `−`; utilidad, MC, resultados y variaciones **siempre** se muestran con signo
  (decisión 23). Precios y totales de una venta, sin signo.
- Ganancia y pérdida **nunca** en verde o rojo: púrpura y naranja.

## 13. Pruebas

- **Backend unit (Jest)**: constructores de asientos (filas de spec §5.9), PPP y PEPS
  (incluida la secuencia que termina en stock 0 y valor 0,00, §5), prorrateo (spec §5.4),
  `math.utils` y el transformer de `Decimal`.
  - **Test de propiedades con semilla fija** para `valuacion.ts` (decisión 58, idea del LCG de
    `fifo.util.spec.ts` de SIAP): cientos de secuencias aleatorias válidas de entradas y salidas
    que terminan en stock 0 con valor 0,00 y Σ salidas = Σ entradas.
- **Backend e2e (Jest + supertest) sobre `faro_test`**: aislamiento por negocio (§6), login,
  venta con su asiento y anulación con su asiento inverso, rechazo de registro en mes cerrado.
  `.env.test`; la base se migra al iniciar y se limpia con `TRUNCATE … CASCADE` entre suites.
- **Frontend**: Karma/Jasmine, como SIAP (pipe `moneda`, guards, servicios de sesión).
  `npm test` en modo watch; `npm run test:ci` corre una sola vez en Chrome headless.
- Al cerrar cada tarea: tests y lint en verde.

### Reloj inyectable (decisión 61)
- `Reloj` en `common/reloj/` (clase abstracta, también token de inyección) con `ahora()` y
  `hoy()` (en `ZONA_HORARIA`) reemplaza toda lectura directa de la hora del sistema para
  **fechas de negocio**: "no posterior a hoy", el periodo de un documento nuevo y la fecha por
  defecto de los documentos. **`fechaHoy()` de SIAP no se porta** (decisión 76):
  `date.utils` expone `fechaDe(instante)` (pura) y `Reloj.hoy()` = `fechaDe(ahora())`. Nunca
  `CURRENT_DATE` en SQL para reglas de negocio.
- `CommonModule` provee `RelojSistema` (la hora real). `RelojFijo` (`fijar(fecha)`,
  `avanzar(dias)`; `AAAA-MM-DD` = mediodía de La Paz; como `FakeTimeProvider` de .NET) se
  usa en los tests con `overrideProvider(Reloj).useValue(new RelojFijo('2026-05-15'))` y en el
  seed de demostración. El proveedor se elige **por código**, no por variable de entorno: en
  producción no hay forma de fijarlo.
- **Fechas técnicas y de seguridad con la hora real**: `fecha_registro`, `fecha_anulacion`,
  bitácora, vigencia del JWT, bloqueo temporal y ventana TOTP. Por eso un documento de la demo
  con `fecha` 15 de mayo tiene `fecha_registro` de hoy: `fecha` es el hecho y `fecha_registro`
  es cuándo se cargó. El e2e del bloqueo temporal escribe `bloqueado_hasta` en el pasado
  directamente en `faro_test`.

### Seed de demostración (decisión 60; hecho en D17, decisiones 237 a 242)
- `npm run seed:demo` (en `src/database/seeds`): solo con `NODE_ENV=development` sobre `faro_dev` y con `DEMO_CLAVE`
  (y las `ADMIN_*`) en `.env.development`; se niega si el usuario `demo` o el negocio demo ya existen. Si falla a mitad,
  queda lo escrito: se borra `faro_dev`, se corre `migration:run` y se repite.
- Usa los **servicios reales** en proceso (`sembrarDemo` en `seeds/demo/escenario-demo.ts`: registro, productos, ajustes,
  compras, POS, gastos, régimen y cierre) con un `RelojFijo` y `RequestContextService.ejecutarConContexto`; no escribe filas a
  mano (salvo `debe_cambiar_clave = false` del cajero). Así también es prueba de integración.
- Recorre **7 meses** hasta el **hoy real** (`sembrarDemo` recibe `hoy`), día por día, y cierra cada mes al llegar el siguiente
  (6 cerrados + el actual abierto). El cierre verifica el cuadre: una demo que termina bien prueba que todo cuadra.
- Datos deterministas (generador mulberry32 con semilla fija, `seeds/demo/generador.ts`) y catálogo en
  `seeds/demo/catalogo-demo.ts`: 10 productos en 5 líneas. Historias del mockup de A6: la leche se vende mucho y pierde (MC > 0,
  UN < 0, también con el General), el azúcar se vende bajo costo, el aceite queda bajo el stock mínimo, el detergente industrial no
  rota, mermas (leche, yogurt, pan) y el cambio de Simplificado a General en el mes 4 de la serie. Gastos de 3.600 Bs al mes
  (alquiler, sueldo y servicios, copiados como recurrentes). Una venta y una compra anuladas en el mes actual.
- Usuarios demo: dueño `demo` y empleado `cajero` (rol Empleado), ambos con `DEMO_CLAVE`, sin 2FA y sin `debe_cambiar_clave`; el
  admin de plataforma, con las `ADMIN_*`, **sin 2FA configurada** (el enrolamiento se muestra en vivo en la defensa; A1 de D16 pide su
  código para restablecer la clave o la 2FA del dueño, así que D18 lo enrola antes). Nunca un secreto TOTP en `.env` ni claves en el código.
- Prueba: `test/seed-demo.e2e-spec.ts` corre el escenario sobre `faro_test` con `hoy = 2026-12-10` (~85 s).

## 14. Diferencias con SIAP

| # | SIAP | FARO | Por qué |
|---|---|---|---|
| 1 | Tailwind no está configurado (solo llega como dependencia de `@angular/build` y `@tailwindcss/forms`; tema prebuilt `azure-blue`) | Tailwind 4.1.12 configurado, sin preflight; tema M3 propio | Decisiones 5 y 23 |
| 2 | `synchronize: true`, sin migraciones | `synchronize: false`, migraciones desde la primera tabla | Esquema versionado y reproducible; triggers y CHECKs viven en migraciones. No hay ejemplos que portar de SIAP |
| 3 | Permisos solo en el frontend | `@RequierePermiso` en el backend | En un SaaS multi-negocio el backend debe impedir el acceso |
| 4 | `setTypeParser(1700, parseFloat)`; `math.utils` solo con `toFixed(2)` | `Decimal` de punta a punta; redondeo a 2 y 4 decimales | Errores de redondeo en montos contables; costos de 4 decimales (spec §5) |
| 5 | Login responde 400 ante cualquier error; ~15 campos `// No uso` | 401 con credenciales malas; respuesta mínima | Semántica HTTP correcta; contrato limpio |
| 6 | Swagger comentado | Swagger en `/api/docs` | Criterio de B1 |
| 7 | `strictNullChecks: false`, `noImplicitAny: false` | `strict: true` | Decisión 33 |
| 8 | `common/utils/anulacion.util.ts` importa `Usuario` desde `@usuario` | `common/` no depende de módulos de dominio | Dependencia oculta; se resuelve en A4 |
| 9 | `dotenv` usado en `main.ts` sin declararlo (llega transitiva) | `@nestjs/config`; `dotenv` declarado si se usa | Dependencias explícitas |
| 10 | `createQueryRunner` y `dataSource.transaction` mezclados | Solo `dataSource.transaction` con `manager` | Decisión 31 |
| 11 | `handleServiceError()`: todo lo no HTTP → 400 | Filtro global con códigos por tipo de error | Decisión 32 |
| 12 | JWT `{ idUsuario }`, selección de rol operativo | JWT `{ idUsuario, idNegocio }`, sin rol operativo | Decisión 22; tenant |
| 13 | Rangos `^` en `package.json` | Versiones exactas (`save-exact`) | Decisión 25 |
| 14 | notiflix, moment, FontAwesome, PrimeNG | `AvisoService` sobre CDK Overlay, date-fns, Material Symbols, solo Material | Decisiones 4, 34 y 116 |
| 15 | `start:dev` con `ts-node-dev --respawn -r tsconfig-paths/register` | `nest start --watch` con `cross-env NODE_ENV=development` | `ts-node-dev` sin mantenimiento desde 2022; la CLI compila con `tsc` y reescribe los aliases, mismo camino que `start:prod` (B1) |
| 16 | `typeorm` 0.3.20 (inyección SQL en `save`/`update`) | `typeorm` 0.3.31 | Parche de seguridad del mismo minor (decisión 74, B2) |
| 17 | `BaseEntity` con `timestamp without time zone` | `timestamptz` | Decisión 75; en SIAP, L12 de `pendientes-siap.md` |
| 18 | `fechaHoy()` lee `new Date()`; `Repository` filtrado a mano por institución | `Reloj` inyectable y `fechaDe()` pura; `NegocioRepository` con falla cerrado | Decisiones 61, 76 y 77 |
| 19 | Sin plugin de Swagger en `nest-cli.json` | Plugin activo (`classValidatorShim`, `introspectComments`) | Decisión 78 |
| 20 | Nest 10.4 (Express 4, `query parser` extendido) | Nest 11.2.10 (Express 5, `query parser` simple) | Decisión 79: Nest 10 no recibe parches; 15 avisos de `npm audit` pasan a 2. B8 (decisiones 111 y 112): parches 11.2.10 y swagger 11.4.8 y `overrides` de `glob`; audit en 0 |
| 21 | `bcrypt` ^5.1.1 (arrastra `tar` vulnerable por `node-pre-gyp`) | `bcrypt` 6.0.0 | Decisión 80: 5 hallazgos de `npm audit` con 5.1.1 (1 crítica) frente a los 2 aceptados |
| 22 | `BaseEntity` sin tenant (SIAP no lo tiene) | `BaseConNegocioEntity` con `BaseNegocioEntity` (NOT NULL) y `BaseNegocioOpcionalEntity` (nullable) | Decisión 81: TypeORM no deja redeclarar columnas heredadas |
| 23 | `PATCH usuario/:id/cambiar-clave` toma el usuario de la ruta, con `update()` y mínimo 4 caracteres; guard JWT solo con firma y vigencia; login que distingue mayúsculas y sin `bcrypt.compare` si el usuario no existe | `POST /auth/cambiar-clave` con el usuario del token, `save()` y `errorDeClave()`; guard que relee usuario, negocio y `version_sesion`; login por `lower(usuario)` con hash ficticio, bloqueo temporal y bitácora | Decisiones 30, 53, 87, 89: un usuario con sesión no debe tocar la clave de otro; un token no sobrevive a la baja, la suspensión ni al cambio de clave; el tiempo de respuesta no revela cuentas |
El inventario de lo que se porta, con sus dependencias ocultas, está en
`docs/base-desde-siap.md` (corregido en A4).
