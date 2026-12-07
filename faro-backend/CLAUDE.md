# faro-backend

API de FARO: NestJS 11 + TypeORM 0.3 + PostgreSQL 16. Es la fuente de verdad del modelo de
datos y de las reglas de negocio. Mapa general y flujo de trabajo: `../CLAUDE.md`.

- **Una tarea a la vez**, con el flujo de revisión del `CLAUDE.md` raíz
  (`docs/revisiones/<ID>.md`).
- Arquitectura, versiones y convenciones: `../docs/architecture.md`. Qué se porta de SIAP (`D:\SIAP-Dev`):
  `../docs/base-desde-siap.md`.

## Scripts
| Comando | Qué hace |
|---|---|
| `npm run start:dev` | API en `http://localhost:3000/api` con `.env.development` (`faro_dev`) |
| `npm run lint` / `lint:check` | ESLint + Prettier (con / sin `--fix`) |
| `npm test` | Unit (`src/**/*.spec.ts`), proceso en `TZ=UTC` |
| `npm run test:e2e` | E2E (`test/**/*.e2e-spec.ts`) sobre `faro_test`, en serie |
| `npm run build` | Compila a `dist/` |
| `npm run migration:generate -- src/database/migrations/<Nombre>` | Migración desde las entidades |
| `npm run migration:create -- src/database/migrations/<Nombre>` | Migración vacía (triggers, CHECKs, seeds) |
| `npm run migration:run` / `:revert` / `:show` | Sobre `faro_dev`; con sufijo `:test`, sobre `faro_test` |

Swagger: `http://localhost:3000/api/docs`. Salud: `GET /api/salud`.

## Reglas
- **El esquema solo cambia con migraciones** (`synchronize: false`). Nunca editar una migración
  ya aplicada: se escribe otra. Se escriben a mano, pero **la entidad declara todo lo que TypeORM
  puede ver** (`@Check`, `@Index(..., { where })`, nombres explícitos de PK, FK e índices; el
  índice de expresión `lower(usuario)` lleva `@Index('nombre', { synchronize: false })`).
  **Criterio de cierre de toda migración**: `npm run migration:generate` contra `faro_dev`
  migrada responde «No changes in database schema» (no se deja el archivo).
- **Claves**: longitud con `errorDeClave()` (mín. 8 caracteres, máx. 72 **bytes**) y hash con
  `hashearClave()` (`@seguridad/utils/clave`, bcrypt costo 12); B4 y B7 reutilizan ambas.
- **Seed del admin de plataforma**: `npm run seed:admin` (idempotente, lee `ADMIN_*` del `.env`).
- **Dueño de desarrollo**: `npm run seed:dueno` (decisiones 154 y 163): negocio completo (por `RegistroService`) y
  usuario `dueno` con clave temporal al azar que se muestra una sola vez. Solo con `NODE_ENV=development`;
  idempotente. Un `dueno` anterior a D2 no tiene plan: se borra a mano y se vuelve a correr.
- **`.env.test` nunca apunta a `faro_dev`**: el setup de los e2e exige que `DB_NAME` termine en
  `_test`. Credenciales reales solo en los `.env.*` ignorados; `.env.example` es la plantilla.
- Una variable nueva de `.env` va a `src/config/env.validation.ts`, a `.env.example` y a
  `architecture.md` §2.
- La conexión se arma solo en `src/database/typeorm.config.ts` (app y CLI).
- Los e2e levantan la app con `test/utils/crear-app.ts` y limpian con `limpiarBase()` en
  `beforeAll`.
- **Sin `any`** en código nuevo de FARO (la regla está en `warn` solo por el código portado).
- `BaseEntity` se importa de `@common/entities`, nunca de `typeorm` (regla de ESLint).
- Aliases por módulo (`@common`, `@seguridad`, `@plataforma`, …, `@database`) en
  `tsconfig.json`, en el bloque `jest` de `package.json` y en `test/jest-e2e.json`: un alias
  nuevo va en los tres.
- Una dependencia nueva se instala exacta (`.npmrc` `save-exact`) y se anota en
  `architecture.md` §1 en la misma tarea. **Antes de instalarla, comprobar que Jest 29 la carga**:
  el `require` de sus `exports` (y el de sus dependencias) debe dar CommonJS. Un paquete o una
  dependencia solo ESM rompe los unit y los e2e (`@nestjs/jwt` 12 y `otplib`, decisiones 86 y 94).
- **Express 5** (Nest 11, decisión 79): los comodines de ruta llevan nombre (`*splat`, `{*splat}`); el
  `query parser` es `simple`, así que `a[]=1` y `a[b]=1` no se parsean. Las listas en un filtro van
  como parámetro repetido (`?estado=1&estado=2`) y el DTO normaliza un solo valor a arreglo con
  `@Transform` antes de `@IsArray` (ver `test/utils/controlador-express5.ts`).
- **Parches de seguridad** del mismo minor: solo dentro del plan de la tarea que los detecta
  (decisión 74). Al cerrar cada tarea, `npm audit --omit=dev` y se anota el resultado.

## `common/` (B2)
- **Todo dato de un negocio se lee con `NegocioRepository`**
  (`NegocioRepositoryFactory.para(Entidad, manager?)`), nunca con `Repository` a mano ni con un
  `idNegocio` escrito en cada consulta. En su QueryBuilder no hay `orWhere()`: las condiciones OR
  van en `andWhere(new Brackets(...))`. Solo `plataforma/` lee varios negocios (decisión 77).
- **Entidades**: heredan de `BaseNegocioEntity` / `BaseAnulableEntity` (`@common/entities`,
  `id_negocio` NOT NULL). Solo las que pueden ser de plataforma (`persona`, `usuario`,
  `rol_usuario`) heredan de `BaseNegocioOpcionalEntity` (nullable): **TypeORM no deja redeclarar
  una columna heredada** (gana la del padre, decisión 81). Fechas técnicas `timestamptz`
  (decisión 75).
- **`bitacora` es la excepción de `NegocioRepository`** (decisión 84): no hereda de ninguna base.
  Toda lectura y escritura pasa por un único `BitacoraService` (`registrar` en B4, `consultar` en
  B7) que toma `idNegocio` e `idUsuario` del contexto, nunca del DTO ni de la ruta, y falla
  cerrado (403) sin `idNegocio` en `consultar`. Solo `plataforma/` lee la de varios negocios.
  Antes de la sesión (login, verificación 2FA) se usa `registrarAcceso(evento, actor, detalle)`,
  con `actor` de la fila de `usuario` leída en el servidor (decisión 88). Nunca la clave ni el
  token en `detalle` ni en un log (decisión 93). Eventos en `seguridad/constants/eventos-bitacora.ts`.
- **`NegocioRepository` devuelve el 403 como promesa rechazada** (sus lecturas son `async`); solo
  `createQueryBuilder()` lanza al crearse.
- **Solo `save()` audita** (`usuario_registro`, `usuario_modificacion`, `id_negocio`). Con
  `update()`, `insert()` o QueryBuilder sobre esas tablas, la auditoría se escribe a mano.
- **Fechas de negocio con `Reloj`** (`reloj.hoy()`, `ahora()`), nunca `new Date()` ni
  `CURRENT_DATE`. Fechas técnicas y de seguridad con la hora real (decisión 61). En tests,
  `overrideProvider(Reloj).useValue(new RelojFijo('AAAA-MM-DD'))`.
- **Montos, costos y tasas con `Decimal`** (`import { Decimal } from 'decimal.js'`), redondeo con
  `redondearMonto` / `redondearCosto`, columnas `numeric` con `decimalTransformer`. Nunca `number`.
- **Errores**: las reglas de negocio lanzan `HttpException` con mensaje en español; el filtro
  global traduce 23505/23503 → 409, 23514 → 400 y lo demás → 500 sin detalles de la base.
  Todo error sale con `{ statusCode, message, error, idSolicitud, metodo, ruta }` y toda
  respuesta lleva `X-Request-Id` (decisión 114, `architecture.md` §10). En un e2e, el cuerpo de
  error se compara con `errorApi(...)` de `test/utils/error-api.ts`.
- **Bitácora de actividad** (B9, decisiones 115 y 120): no se escribe a mano. El filtro registra
  los errores y `ContextoRequestInterceptor` las escrituras exitosas, vía
  `ActividadService.registrar` (`insert` sin esperar, nunca el cuerpo). Un e2e que la lee sondea
  la base por `id_solicitud` (ver `test/actividad.e2e-spec.ts`). Un log nuevo de un error lleva
  el prefijo `[idSolicitud]`.
- **Swagger**: el plugin de la CLI documenta los `*.dto.ts` y `*.entity.ts`; se escribe
  `@ApiProperty` solo para `example`, enums o tipos que el plugin no infiere.

## Auth (B4)
- **Guard JWT global** (`seguridad/auth/guards/jwt-auth.guard.ts`, `APP_GUARD` en `AuthModule`):
  toda ruta exige sesión salvo las `@Publico()` (login, salud), donde ni lee el token. Relee en
  cada request usuario, negocio y `version_sesion` (401 si algo no cuadra). Con
  `debe_cambiar_clave`, 403 salvo en rutas `@PermitidoConClaveTemporal()` (solo el cambio de
  clave). Una ruta protegida con Swagger lleva `@ApiBearerAuth()`.
- El usuario de la sesión sale del **contexto** (`RequestContextService`), nunca de un `:id` en la
  ruta ni del body.
- **`version_sesion`** (decisión 87): quien cambie la clave, la restablezca (B7) o active o
  desactive la 2FA (B5) la sube; eso cierra las demás sesiones.
- `seguridad/auth` lee `usuario` con un `Repository` normal (por login o por la PK del token):
  corre antes de que haya negocio en el contexto. Fuera de ahí, `usuario` y `persona` se leen
  con `NegocioRepository`.
- E2E: una ruta de prueba se marca `@Publico()` o `@SoloAutenticado()` y se llama con un token de
  `POST /api/auth/login`; los usuarios se crean con `test/utils/usuarios-de-prueba.ts` (clave
  aleatoria). Varios logins seguidos cuentan para el bloqueo: cada caso usa su propio usuario.

## 2FA (B5)
- Flujo y contrato: `architecture.md` §11 (decisiones 50, 94 a 98). El login responde una unión
  discriminada por `estado` (`OK` | `CONFIGURAR_2FA` | `VERIFICAR_2FA`); la 2FA es obligatoria
  para el admin de plataforma.
- **Token temporal** (`TokenService.firmarTemporal`, 5 min, `proposito: '2fa'`): el guard lo
  acepta solo en rutas `@SoloTokenTemporal2fa()` y deja `request.usuario2fa` (léelo con
  `@Usuario2fa()`), **no** `usuarioActual`: el contexto no tiene sesión. Por eso la 2FA escribe
  con QueryBuilder y `usuario_modificacion` a mano, y la bitácora con `registrarAcceso`.
- Fallos de clave y de código suman en `IntentosService` (`sumarFallo`, `reiniciar`,
  `estaBloqueado`); con 2FA pendiente la clave correcta no reinicia el contador.
- TOTP solo vía `seguridad/utils/totp.ts` (otplib por paquetes sueltos, decisión 94) y siempre con
  la **hora real**: un test con instante fijo pasa `epoch` (segundos), nunca `RelojFijo`.
- `totp_secreto` se cifra con `CifradoTotpService` (AES-256-GCM, AAD por usuario); nunca se
  guarda ni se registra el secreto, la `uri`, un código o un token.
- E2E: `test/utils/totp-de-prueba.ts` genera los códigos con otplib (`codigoTotp`,
  `secretoDeUri`). Un admin de prueba recibe `CONFIGURAR_2FA`: enrólalo por la API (ver
  `test/dos-factores.e2e-spec.ts`).

## Permisos (B6)
- Diseño y contrato: `architecture.md` §7 y §11 (decisiones 99 y 100). Todo vive en
  `seguridad/permiso/`.
- **Denegar por defecto**: toda ruta lleva `@Publico()`, `@SoloAutenticado()` (acciones de la
  propia cuenta) o `@RequierePermiso(MODULOS.X, OPCIONES.Y)`; sin ninguna, `PermisoGuard` responde
  403 y `src/rutas-con-permiso.spec.ts` hace fallar `npm test`. Los códigos salen de `MODULOS` y
  `OPCIONES` (no compila uno que no exista). El permiso se consulta en cada request; no va en el
  JWT.
- **Costos**: una respuesta con costo, margen o valor de inventario lleva
  `@OmitirSinVerCostos(MODULOS.X, ['campo', ...])` con la lista de claves explícita (decisión 100).
- **Un módulo o una opción nueva es una migración propia** que inserta el módulo, sus pares en
  `modulo_opcion_sistema` y llama a `otorgarARolesFijos(queryRunner, 'codigo')`
  (`src/database/utils/`), para que el Dueño de cada negocio y el rol de plataforma lo reciban; se
  suma también a `constants/catalogo.ts` y a `MODULOS`. El e2e «todo rol fijo tiene todos los
  pares de su ámbito» falla si se olvida. No se edita la migración `Permisos`.
- **Roles de un negocio nuevo**: `crearRolesIniciales(manager, idNegocio)` (D2 lo llama dentro de
  la transacción del registro). El rol de plataforma lo repone `asegurarRolPlataforma`.
- Los permisos de un rol solo se tocan tras resolver el rol con `NegocioRepository` (404 si es de
  otro negocio). Un `PUT` de permisos no concede ni quita lo que el rol del editor no tiene
  (anti-escalada); B7 aplica la misma regla al asignar un rol a un usuario.
- E2E: `crearUsuarioDePrueba` asigna rol (`rol: 'DUENO' | 'EMPLEADO'`, por defecto Dueño; el
  rol de plataforma si no hay negocio). `limpiarBase()` **no** vacía las tres tablas de catálogo
  (`TABLAS_DE_CATALOGO`) y repone el rol de plataforma. Para un usuario con permisos exactos,
  ver `conPermisos` en `test/permisos.e2e-spec.ts`.
- Un alias nuevo de `tsconfig.json` se escribe con `./src/...` (sin `baseUrl`, decisión 101).

## Usuarios, bitácora y 2FA del dueño (B7)
- Contrato y reglas: `architecture.md` §11 (decisiones 102 a 105). Usuarios en
  `seguridad/usuario/`, personas en `seguridad/persona/`.
- **Quien actúa sobre otro usuario cubre su rol** (`paresFaltantes`, `usuario/utils/jerarquia.ts`):
  el rol actual del objetivo y el rol que se asigna. Nadie toca su propia fila ni al Dueño, y el
  rol fijo no se asigna. Toda ruta nueva que cambie el rol, la clave o el estado de otro usuario
  pasa por esta regla; `UsuarioService.objetivoGestionable` / `rolAsignable` son el punto único.
- **Restablecer y desbloquear** son `UsuarioClaveService` (operaciones con el actor, `UPDATE`
  explícito con `usuario_modificacion`): D16 las reusa desde plataforma. Un evento de plataforma
  sobre un usuario de un negocio debe quedar en la bitácora **de ese negocio** (hoy `registrar` usa
  el negocio del contexto: D16 agrega la variante que lo recibe).
- Una persona o un usuario se leen con `NegocioRepository`; una referencia de otro negocio
  (`idPersona`, `idRolUsuario`) responde 404. La salida de usuarios es un DTO explícito: nunca la
  clave ni el secreto TOTP. El login repetido responde siempre el mismo mensaje (decisión 105).
- **Bitácora**: `BitacoraService.consultar` toma el negocio del contexto (403 sin él) y es el
  único camino de lectura; paginación común en `common/dto/paginacion.dto.ts`. Un evento nuevo se
  agrega a `EVENTOS_BITACORA` (alimenta `GET /api/bitacora/eventos`).
- **2FA con sesión** (`Cuenta2faService`, `/api/cuenta/2fa`): solo el Dueño; tocar el segundo factor
  pide clave (configurar) o clave y código (desactivar, regenerar); un fallo responde 400 y suma al
  bloqueo. Lo que comparte con el login vive en `SegundoFactorService`.
- E2E: `test/utils/roles-de-prueba.ts` (`crearRolConPermisos`, `crearUsuarioConPermisos`) arma un
  usuario con permisos exactos; las filas de bitácora con fecha fija se insertan directo con horas
  locales (`-04`) para probar `desde`/`hasta`.

## Plataforma (D1)
- Modelo y reglas: `architecture.md` §7 Plataforma y §9 (decisiones 39, 59 y 140 a 147). Todo
  vive en `plataforma/`.
- **Todo documento** (D8 a D11) llama `PeriodoService.asegurarAbierto(manager, fecha)` como
  **primer paso** de su transacción: valida la fecha (no futura según `Reloj`, no antes de
  `fecha_inicio`, mes posterior al último cerrado), lee el **negocio** con `FOR SHARE` (el cambio de régimen
  espera a los documentos en curso, decisión 190), crea el periodo si es un mes nuevo y lo bloquea con `FOR SHARE`. Las reglas puras están en `plataforma/utils/fechas-periodo.ts`.
- El número del documento sale de `CorrelativoService.siguiente(manager, tipo)` (un `upsert` que
  bloquea la fila hasta el `COMMIT`), después de bloquear las existencias.
- El régimen de un documento es `RegimenService.vigenteEn(fecha, manager)` (copiar su
  `idRegimen`); la sucursal, `SucursalService.principal(manager)` mientras no haya sucursales (P+).
- `metodo_valuacion` y `fecha_inicio` son fijos: ningún DTO de entrada los lleva.
- Lo que el registro (D2) crea sin contexto está en `plataforma/utils/negocio-inicial.ts`.
- E2E: `crearNegocioDePrueba(dataSource, nombre, { fechaInicio, metodoValuacion, regimen })` deja
  el negocio como el registro (sucursal, régimen, primer periodo, correlativos);
  `crearApp(extras, { reloj: new RelojFijo('AAAA-MM-DD') })` fija el reloj; el documento de
  prueba es `test/utils/controlador-documento-prueba.ts`. Un mes «cerrado» se marca con un
  `UPDATE` directo hasta D13. `regimen_tributario` está en `TABLAS_DE_CATALOGO`.

## Registro, plan de cuentas y régimen (D2)
- Contrato y reglas: `architecture.md` §7 y §11 (decisiones 156 a 163).
- **`POST /api/registro`** (`@Publico()`, `RegistroService`): una transacción; recibe datos ya validados
  y `{ debeCambiarClave }`. **No revela si un correo existe**: 409 genérico siempre y el motivo en la
  bitácora de plataforma (`REGISTRO_RECHAZADO`); `hashearClave` va antes de consultar el correo.
  `ThrottlerGuard` solo en este controlador (`REGISTRO_LIMITE`, `REGISTRO_VENTANA_SEGUNDOS`).
- `ConfigModule.forRoot` valida el entorno **al cargar `AppModule`**: un e2e que cambie una variable de
  `.env` la fija antes y carga `crearApp` con `await import` (ver `test/registro-limite.e2e-spec.ts`).
- El plan de cuentas y las categorías de un negocio nuevo: `crearPlanDeCuentasInicial` y
  `crearCategoriasGastoIniciales` (los mismos que usa `crearNegocioDePrueba`). Las cuentas se resuelven por
  `codigo_sistema` (`CODIGOS_SISTEMA`), nunca por el código contable.
- Una categoría de gasto se crea **solo** con `crearCategoriaGasto` (bloquea la agrupadora `5.2.1` y crea
  la subcuenta en la misma transacción).
- **Cambio de régimen**: `RegimenService.cambiar`; `hayDocumentosDesde` (409) mira compras, ventas y gastos, también
  anulados, con SQL (D5, decisión 189; los ajustes no dependen del régimen). Eventos nuevos de bitácora: `NEGOCIO_REGISTRADO`, `REGISTRO_RECHAZADO`,
  `CAMBIO_REGIMEN`.

## Catálogo (D4)
- Contrato y reglas: `architecture.md` §7 Catálogo (decisiones 181 a 186). Todo vive en `catalogo/`
  (`linea`, `producto`, `proveedor`, `prorrateo_linea`).
- **FK compuestas** (decisión 169): `@JoinColumn([...])` con las dos columnas, **el nombre de la FK en cada
  elemento** (no en un segundo argumento). Destino: `@Index('uq_<tabla>_negocio', [id, 'idNegocio'], { unique: true })`.
  Un e2e inserta por SQL una fila que apunta a otro negocio y espera `23503`.
- **Un alta con `save()` va con `repositorio.create({...})`**: `AuditoriaSubscriber` solo pone `id_negocio` y
  `usuario_registro` en instancias de entidad; un objeto plano da `id_negocio` nulo (500). **Un update con
  `save()` va sobre una instancia, nunca un objeto plano**: `repositorio.save(repositorio.create({ id, ... }))` (o la
  entidad leída). Con un objeto plano el update se guarda, pero sin `usuario_modificacion` ni la verificación de negocio
  de `beforeUpdate`. Con `update()`/`insert()`/QueryBuilder, la auditoría va a mano.
- Con `innerJoinAndSelect` y `skip/take`, `orderBy('lower(p.nombre)')` falla en TypeORM: se ordena por la
  columna (`p.nombre`).
- Listados paginados con `datosDePagina` (`catalogo/utils/numeros.ts`); montos y cantidades como string con su
  escala (`aMonto`, `aCantidad`); entradas con `FORMATO_MONTO`, `FORMATO_CANTIDAD` y `FORMATO_PORCENTAJE`.
- **Prorrateo por línea**: `GET`/`PUT /api/negocio/prorrateo-lineas`; `errorDePorcentajes` (pura) es la regla
  «suma 100 exacto con `Decimal`» y la reutiliza el cierre (D13).
- **Proveedor**: nombre y contacto viven en `persona`; el alta crea persona y proveedor en una transacción.
  `PersonaNuevaDto.tipo` admite `JURIDICA` (razón social, sin apellidos).
- E2E: `test/utils/catalogo-de-prueba.ts` (`prepararCatalogo`) deja dos negocios, sus Dueños y un Empleado de A.
  En un e2e no se crean varios `request` a la vez (`ECONNREFUSED`): se encadenan con `await`.

## Núcleo (D5)
- Esquema: `architecture.md` §7 (decisiones 165 a 180, 188 y 189); migración `NucleoEsquema`. Entidades en
  `inventario/`, `compras/`, `ventas/`, `gastos/` (`Gasto`) y `contabilidad/` (`Asiento`, `AsientoDetalle`).
- **Tres bases**: cabeceras `BaseAnulableEntity`; `existencia` y `lote` `BaseNegocioEntity`; detalles, kardex y
  asientos `BaseInmutableNegocioEntity` (sin `id_estado` ni columnas de modificación). **Las inmutables también se
  insertan con `save()` sobre instancias** (`repositorio.create`): el subscriber pone `id_negocio` y
  `usuario_registro` (decisión 188). `requireActiveEntity` no compila con ellas.
- **Triggers** (la base, no solo el servicio): detalles, kardex y asientos rechazan `UPDATE`/`DELETE` (`23001`); una
  cabecera solo admite `anularRegistro` (`23001` si cambia otra columna, se desanula o se borra); un asiento con menos
  de 2 líneas o descuadrado falla **al `COMMIT`** con `P0001` (500). Todos responden 500. `TRUNCATE` no los dispara.
- **Columnas**: `ColumnaMonto`, `ColumnaCosto`, `ColumnaCantidad` y `JoinColumnCompuesta` (`common/utils/columnas.ts`);
  dominios en constantes (`MEDIOS_PAGO`, `TIPOS_AJUSTE`, `TIPOS_KARDEX`, `TIPOS_VENTA`, `TIPOS_ASIENTO`).
- Una migración con muchas tablas: se generó el borrador con `migration:generate`, se revisó y se sumaron los triggers.
  En un `String.replace` con texto de reemplazo, `$$` se vuelve `$`: los cuerpos `plpgsql` se pegan con una función.
- E2E: `test/utils/nucleo-de-prueba.ts` inserta filas por SQL (`prepararNegocioNucleo`, `fila<Tabla>`, `asientoCuadrado`,
  que va en su transacción por el cuadre diferido); `test/utils/controlador-nucleo-prueba.ts` escribe con sesión
  (asiento por `save(create())`, `anularRegistro`). Un caso de `CHECK` viola **una** regla y compara la restricción.

## Contabilidad (D6)
- Reglas: `architecture.md` §8 (decisiones 170 a 173 y 191 a 193). `AsientoService` lo exporta `ContabilidadModule`.
- **Un documento registra su asiento así**: `desglosarImpuestos` (con `tasasDelDocumento`) llena el desglose del
  documento; el constructor puro (`asientoCompra`, `asientoVenta` + `asientoCostoVenta` con `unirAsientos`, `asientoGasto`,
  `asientoAjuste`, `asientoInventarioInicial`) arma el `AsientoConstruido`; y `AsientoService.registrar(manager, { origen,
  fecha, construido })` lo inserta **en la transacción del documento**. Un construido sin líneas (valor cero) no se
  inserta: `registrar` devuelve `null` (decisión 191).
- **Anular**: `delDocumento(manager, origen)` → `revertir(manager, { idAsiento, fecha })` con la fecha de la decisión 55
  (en un gasto, la del original). Si `delDocumento` da `null`, el servicio del documento rearma su construido y, si tiene
  líneas, lanza un `Error` (500): un `null` no esconde un documento con valor y sin asiento. La cabecera se bloquea antes
  de calcular la fecha, para que dos anulaciones del mismo documento no lleguen al trigger.
- **Nunca un código contable** (`1.1.4.01`) fuera de `PLAN_DE_CUENTAS_INICIAL`: los constructores usan `codigo_sistema`
  (o el `id_cuenta` de la categoría de gasto) y una guarda en `constructores-asiento.spec.ts` lo vigila.
- Errores: un asiento mal armado (`AsientoDescuadradoError`), una cuenta que falta o un auxiliar mal puesto son bugs →
  500. Las reglas del usuario (fecha de la reversión, mes cerrado) → 400; revertir dos veces o una reversión → 409.
- E2E: `test/utils/controlador-asiento-prueba.ts` llama al servicio con sesión (`lineasDto` pasa un construido al cuerpo).
  Para dos transacciones a la vez, dos `QueryRunner` y `ejecutarConContexto`, esperando la espera en `pg_stat_activity`
  (ver `test/asientos.e2e-spec.ts`). Un mes «cerrado» por `UPDATE` directo lleva también `fecha_cierre` (`ck_periodo_cierre`).

## Inventario (D7)
- Reglas: `architecture.md` §5 (redondeo), §7 Inventario y §9 (decisiones 29, 54 a 56, 58 y 194 a 198).
  `InventarioService` lo exporta `InventarioModule`; la valuación pura está en `inventario/utils/valuacion.ts`.
- **Un documento mueve stock así** (en su transacción, después de `asegurarAbierto`):
  `bloquearExistencias(manager, { idSucursal, idProductos, fecha })` → `registrarEntrada` / `registrarSalida` con el
  objeto bloqueado → el asiento con el **valor devuelto** (`registrarSalida` da el costo de la venta). Solo
  `ExistenciasBloqueadas` mueve stock: no se arma a mano.
- **Anular**: `asegurarAbierto(fechaOriginal)` → `bloquearParaAnular` (calcula la fecha de la decisión 55; 400 si cae en
  otro mes) → `revertirMovimientos(manager, bloqueadas, origen)` por cada línea → `AsientoService.revertir` con
  `bloqueadas.fecha`. Una entrada con salidas vigentes posteriores (PPP) o con su lote consumido (PEPS) → 400.
- El bloqueo también lee los productos `FOR SHARE` (400 si uno está desactivado, también al anular), valida la sucursal
  y exige todas las existencias pedidas (500 si falta una: `uq_existencia` no lleva `id_negocio`).
- `ProductoDto` trae `stock`, `costoPromedio` y `valor`; el controlador omite los dos últimos sin `productos.ver_costos`.
  `DELETE` de un producto con stock → 409.
- E2E: `test/utils/controlador-inventario-prueba.ts` (`mover`, `anular`) sobre líneas de documento insertadas por SQL.
  **Para probar un bloqueo con dos transacciones**, la primera solo bloquea antes de que la segunda empiece: si la
  primera ya escribió la fila, el `INSERT … ON CONFLICT` de la segunda espera por su cuenta y oculta la falta del
  `FOR UPDATE`. Comprobar que el e2e falla sin el bloqueo.
- Un test de propiedades con miles de pasos no lleva `expect` dentro del bucle (tardaba 20 s): una función que lanza con
  la secuencia y el paso (ver `valuacion.spec.ts`).

## Ajustes (D8): el molde de un documento
- Reglas: `architecture.md` §7 Documentos y §9 (decisiones 178, 191 y 199 a 203). `AjusteInventarioService` es el modelo
  que siguen compras, ventas y gastos (D9 a D11).
- **Registrar**, en una transacción y en este orden:
  1. `PeriodoService.asegurarAbierto(manager, fecha)` (negocio y periodo `FOR SHARE`);
  2. `SucursalService.principal` y `InventarioService.bloquearExistencias` (existencias `FOR UPDATE`, productos `FOR SHARE`,
     regla de orden); **las reglas entre filas** (un inicial vigente, el conteo contra el stock) van **después** de este
     bloqueo, así dos documentos a la vez se ponen en fila;
  3. el valor de cada salida con `valuarSalida` (**antes** de insertar la línea: la línea guarda el valor y el kardex
     necesita su id; en D10, `venta_detalle.costo`) y el de cada entrada con `redondearMonto(cantidad × costo)`;
  4. `CorrelativoService.siguiente`, la cabecera y las líneas con `save(repositorio.create(...))`;
  5. `registrarEntrada` / `registrarSalida` (con `valorEsperado`) por línea;
  6. el constructor del asiento con el valor de las líneas y `AsientoService.registrar` (`null` si vale cero).
- **Anular**, en una transacción: la cabecera sin bloqueo (404) → `asegurarAbierto(fechaOriginal)` → la cabecera
  `FOR UPDATE` (400 si ya está anulada) → `bloquearParaAnular` → `revertirMovimientos` por línea → `anularRegistro` →
  `delDocumento`: con asiento, `revertir` con `bloqueadas.fecha`; con `null`, rearmar el construido desde las líneas y
  `Error` (500) si tiene líneas. **Después del `COMMIT`**, bitácora `ANULACION_DOCUMENTO` (`documento`, `id`, `numero`,
  `fecha`).
- Quién anuló: `conUsuarioAnulacion(negocios, registros)` (`seguridad/utils/usuario-anulacion.ts`, una sola consulta).
- Lecturas: `InventarioConsultaService` (stock valorado con `totalValor` de todo el filtro, kardex con `saldoAnterior`).
  `@OmitirSinVerCostos` a nivel de clase en cada controlador.
- E2E: `test/ajustes-inventario.e2e-spec.ts`. **Para forzar dos operaciones a la vez** que pasan por un bloqueo, una
  transacción aparte retiene un recurso común (la existencia) hasta que `pg_stat_activity` muestre a las dos esperando;
  si no, la primera puede terminar antes de que empiece la segunda y el e2e pasa sin el bloqueo.

## Compras (D9)
- Reglas: `architecture.md` §7 Documentos (decisiones 15, 177, 204 y 205). Sigue el molde de «Ajustes (D8)»; lo propio:
  - después de `asegurarAbierto`, el régimen de la fecha con `RegimenService.vigenteEn(fecha, manager)` (con el negocio
    ya `FOR SHARE`, decisión 190): `conFactura` con un régimen que no factura → 400;
  - el proveedor opcional con `requireActiveEntity` (404 si es de otro negocio o está inactivo);
  - las líneas con **cantidad e importe**: `armarCompra` (`compras/utils/compra.ts`) arma el desglose con
    `tasasDelDocumento('COMPRA', …)` y `desglosarImpuestos`; el kardex recibe el `neto` exacto y su `costo_unitario`.
- Sin `compras.ver_costos` se omiten todos los montos (`@OmitirSinVerCostos` a nivel de clase).
- E2E: `test/compras.e2e-spec.ts`; la venta que bloquea una anulación se hace con `controlador-inventario-prueba`
  (desde D10 hay servicio de ventas: `test/ventas.e2e-spec.ts` lo prueba por la API).

## Ventas (D10)
- Reglas: `architecture.md` §7 Documentos y §10 (decisiones 119, 170 y 206 a 209). Sigue el molde de «Ajustes (D8)»;
  `VentaService.registrar(manager, pedido)` es el núcleo de las dos formas (POS y resumida). Lo propio:
  - el **costo** de cada línea con `valuarSalida` antes de insertarla (`venta_detalle.costo NOT NULL`) y
    `registrarSalida` con `valorEsperado`; **un** asiento con `construidoDeVenta` (`ventas/utils/venta.ts`, venta y costo
    unidos), que también rearma la anulación;
  - el POS no recibe precio ni fecha: el precio es `producto.precio_venta` y la fecha `reloj.hoy()` (decisión 206).
- **Envíos con clave** (patrón para todo `POST` con `claveEnvio`; venta, compra y gasto, decisión 212):
  - el servicio registra con `registrarConClave({ claveEnvio, restriccion, buscar, registrar })`
    (`common/utils/envio-con-clave.ts`): busca la clave **antes de validar nada** y, si es un reenvío (`exigirReenvio`:
    mismo `usuario_registro` y mismo tipo), devuelve lo guardado, que el servicio marca con `comoRepetido(...)`; otra
    cosa con esa clave → 400;
  - si el registro falla, vuelve a buscar la clave **fuera de la transacción**: si ya está, otro envío terminó primero
    (el 23505 de **esa** restricción, `esViolacionDe`, o el stock que ya vendió) y se devuelve lo guardado;
  - una tabla nueva con clave lleva `clave_envio uuid` y `uq_<tabla>_clave_envio (id_negocio, clave_envio) WHERE
    clave_envio IS NOT NULL` (migración `ClaveEnvioDocumentos`);
  - el método del controlador lleva `@UseInterceptors(EnvioRepetidoInterceptor)` (200 en vez de 201). Va en el
    **método**: un interceptor de clase que copie la respuesta (`OmitirSinVerCostos`) borraría la marca, que es un
    símbolo no enumerable.
- `ver_costos`: solo `costo` y `totalCosto` (la venta neta y los impuestos no son costos); el comprobante del POS no los
  trae nunca.
- E2E: `test/ventas.e2e-spec.ts`. Los **dos envíos a la vez** llaman al servicio con `ejecutarConContexto` y la
  existencia retenida (como en D8); hay un caso con stock para una sola venta. Los dos fallan sin la relectura de la clave.

## Gastos (D11)
- Reglas: `architecture.md` §7 Documentos (decisiones 55, 210 a 212). Sigue el molde de «Ajustes (D8)» **sin lo de
  stock**: no hay existencias, regla de orden ni kardex. `GastoService.registrarEn(manager, pedido)` es el núcleo del alta
  y de la copia; `armarGasto` y `construidoDeGasto` (`gastos/utils/gasto.ts`) arman el desglose y el asiento con la
  subcuenta de la categoría (`idCuenta`).
- **Se anula con su misma fecha** (decisión 55): sin `bloquearParaAnular`; `asegurarAbierto(fecha del gasto)` → cabecera
  `FOR UPDATE` → `revertir` con esa fecha.
- **Copia de recurrentes** (decisiones 210 y 211): `GET /recurrentes` lista y `POST /copiar-recurrentes` registra lo
  elegido en una transacción, con los orígenes `FOR UPDATE` en orden de id **después de `asegurarAbierto`**; con el
  origen bloqueado, una consulta nueva ve la copia que otra transacción confirmó (va a `yaCopiados`). `es_recurrente`
  no cambia después de registrar (`fn_documento_solo_anulacion`): la cadena se corta copiando con `esRecurrente: false`.
- La ruta `GET recurrentes` va **antes** de `GET :id` en el controlador.
- E2E: `test/gastos.e2e-spec.ts`. **Dos copias a la vez**: con el origen retenido; el periodo del mes de la copia tiene
  que existir antes, porque si no la segunda espera en su creación y el e2e pasa aunque falte el `FOR UPDATE` del origen
  (comprobado).

## Contabilidad: libros y cuadre (D12)
- Reglas: `architecture.md` §8 «Control de cuadre» (decisiones 213 a 215). Todo es **lectura**: SQL con el `idNegocio`
  del contexto como parámetro (§6), nunca de la query. `LibroService` (plan de cuentas, diario, mayor) y `CuadreService`.
- **`CuadreService.delMes(idNegocio, mes, manager?)`** es lo que usa el cierre (D13), dentro de su transacción. Lee las
  sumas con SQL y `armarCuadre` (`contabilidad/utils/cuadre.ts`, puro) arma los valores por producto, G y las tres
  igualdades: ahí se prueba la lógica, no en el e2e. `delMes` no valida el mes; la ruta lo valida con `resolverMes`
  (`contabilidad/services/mes-consulta.ts`).
- **El kardex se lee con SQL** (`DISTINCT ON` la última fila con `fecha <= fin de mes`): `ContabilidadModule` no puede
  importar `InventarioModule`, que ya lo importa a él.
- **Mayor**: el saldo acumulado sale de una ventana (`SUM … OVER (PARTITION BY <gestión> ORDER BY fecha, numero,
  id_asiento_detalle)`) sobre todo el rango, así una página cualquiera trae su saldo; las cuentas de resultados
  reinician el 1 de enero (decisión 214) y el saldo anterior solo cuenta en la gestión de `desde`.
- Un `date` en SQL crudo se lee como `fecha::text` (si no, `pg` lo convierte en `Date`); los `numeric` llegan como string y
  se pasan por `Decimal` antes de `aMonto`.
- E2E: `test/contabilidad.e2e-spec.ts` arma el escenario **por la API** (ajustes, compras, ventas, gastos y
  anulaciones de D8 a D11) en noviembre y diciembre y avanza el `RelojFijo` a enero al final (`reloj.fijar`). Los ids
  de compra, venta y gasto se repiten: un documento se reconoce por `tipo` **e** `id`. El descuadre se provoca con un
  asiento `MANUAL` por SQL en su propia transacción (el cuadre diferido) y con un `numero` alto (`uq_asiento_numero`).

## Cierre (D13)
- Reglas: `architecture.md` §7 Cierre y §9 (decisiones 39, 140, 175, 176 y 216 a 219). Todo en `cierre/`; migración
  `CierreMensual`. La foto (`resultado_mensual`, `resultado_mensual_producto`) es `BaseInmutableNegocioEntity` **sin**
  trigger: la reapertura la borra con `manager.delete(..., { idNegocio, idPeriodo })`.
- **Orden de bloqueos** (decisión 219): negocio `FOR SHARE` → (cierre) M−1 `FOR SHARE` → M `FOR UPDATE` (después del
  `INSERT … ON CONFLICT`, un mes vacío no tiene fila) → `ResultadoMensualService.calcular` con **el mismo `manager`**.
  La reapertura: M `FOR UPDATE` y recién entonces mira M+1. Toda operación nueva que toque varios meses los toma en
  orden ascendente.
- **El resultado del mes se calcula, no se guarda, hasta el cierre**: `ResultadoMensualService.calcular` (cuadre de
  D12 + unidades + prorrateo) no escribe; D14 lo usa para la vista preliminar. El prorrateo puro está en
  `cierre/utils/prorrateo.ts` (mayor resto: `Σ G_i + sin asignar = G` exacto).
- Las rutas `POST /cierre/cerrar` y `/reabrir` responden 200 (`@HttpCode(200)`): no crean un recurso.
- Lecturas de varias consultas sin bloqueo: `enLecturaConsistente(dataSource, (m) => …)`
  (`contabilidad/services/mes-consulta.ts`, `REPEATABLE READ` de solo lectura); dentro, **toda** lectura con `m`.
- E2E: `test/cierre.e2e-spec.ts`. Para dos operaciones a la vez se retiene la fila de `periodo` (`FOR UPDATE`, o
  `FOR SHARE` para simular un documento en curso que inserta su gasto y su asiento en esa misma transacción) y se
  espera en `pg_stat_activity`. El e2e de A1 falla sin el `FOR SHARE` de M−1 (comprobado).

## Análisis (D14)
- Reglas y contrato: `architecture.md` §7 «Análisis (D14)» (decisiones 220 a 223). Solo lectura, en `analisis/`:
  `EstadoResultadosService` sirve el estado de resultados y el ranking (D15 lo reutiliza).
- **Mes cerrado = su foto** (línea al cerrar); **mes abierto = `ResultadoMensualService.calcular` en vivo** con
  `{ tolerarProrrateoIncompleto: true }`, `estado: 'PRELIMINAR'`. El estado del periodo se lee **dentro** del mismo
  `enLecturaConsistente` que la lectura (una reapertura en medio dejaría `CERRADO` sin foto).
- **Costos**: `CAMPOS_DE_COSTO` (`dto/analisis.dto.ts`) con `@OmitirSinVerCostos` en cada controlador. Un campo nuevo
  que permita despejar el costo entra a esa lista. Los `avisos` no llevan montos.
- El armado (`utils/estado-resultados.ts`) es puro: líneas = suma de productos; `resultadoNegocio` = Σ UN − G sin asignar.
- E2E: `test/analisis.e2e-spec.ts` (reloj en diciembre; compara con el cuadre de D12 y con la foto tras cerrar).

## Dashboard (D15)
- Contrato: `architecture.md` §7 «Análisis» (decisiones 224 a 228). `DashboardService` (`analisis/`) arma la serie de
  los últimos N meses con **un solo** `enLecturaConsistente` y `EstadoResultadosService.delMes(manager, idNegocio, mes)`
  por mes (la foto si está cerrado, la preliminar si no). Todo mes nuevo de una serie se lee dentro de esa instantánea.
- La serie y la variación son puras (`utils/serie-mensual.ts`): `variacionDe` divide por el **valor absoluto** del
  anterior (`null` si es 0); el régimen y su marca salen del historial de `negocio_regimen`, no de la fila anterior.
- **Costos**: las claves de la serie y de `variacion` se llaman como las de `CAMPOS_DE_COSTO`; así la misma lista las
  omite sin `ver_costos` a cualquier profundidad. Un campo derivado nuevo con otro nombre hay que sumarlo a la lista.
- E2E: `test/dashboard.e2e-spec.ts`. Para cambiar de régimen en el escenario: `POST /api/negocio/regimen` con el mes
  abierto y **antes** de registrar documentos de ese mes. Una sola transacción por petición se prueba con un `spyOn` a
  `DataSource.transaction`. El nombre de una línea de prueba no puede ser `Línea <id>` (lo usa `prepararNegocioNucleo`).

## Admin de plataforma (D16)
- Contrato: `architecture.md` §11 «Admin de plataforma» (decisiones 229 a 236). `AdminPlataformaModule` vive en
  `plataforma/admin/` y **no importa ningún módulo comercial** (compras, ventas, inventario, contabilidad, cierre,
  análisis, catálogo, gastos) ni llama a `delMes`: `admin-importaciones.spec.ts` lo comprueba leyendo los `import`.
  Un servicio nuevo de ahí que necesite algo comercial rompe ese unit, y es la señal de que no va en plataforma.
- El autor sale de `@ActorPlataforma()` (falla si la sesión es de un negocio); el negocio, del `:id` de la ruta, y el
  dueño se busca en el servidor. Ningún DTO lleva `idNegocio` ni `idUsuario`.
- **Bitácora**: una acción del admin sobre un negocio va a `BitacoraService.registrarEnNegocio` (autor del contexto,
  negocio de la fila leída), que lanza 403 con un negocio en el contexto. `UsuarioClaveService` la usa solo con actor
  `PLATAFORMA`. `AdminBitacoraService` muestra `id_negocio` nulo **o** (evento de `EVENTOS_DE_ADMIN` **y** autor con
  `id_negocio` nulo); un evento nuevo del admin se suma a esa lista, nunca se filtra solo por autor.
- La clave temporal del dueño se genera en el servicio, sale solo en la respuesta (`Cache-Control: no-store`) y no entra
  a ninguna bitácora. `restablecer-clave` y `restablecer-2fa` piden el código 2FA del admin
  (`ReautenticacionAdminService`): TOTP con antirreúso, así que en un e2e el código se renueva con
  `UPDATE usuario SET totp_ultimo_paso = NULL` antes de generarlo (helper `codigoAdmin`).
- E2E: `test/admin-plataforma.e2e-spec.ts`. La bitácora de los negocios de prueba trae `LOGIN_OK` de cada login:
  los helpers de eventos lo excluyen.

## Seed de demostración (D17)
- Contrato: `architecture.md` §13 (decisiones 237 a 242). `seeds/seed-demo.ts` solo arma el entorno (guardas, `DEMO_CLAVE`,
  `ADMIN_*`, `RelojFijo`, `AppModule` como contexto) y llama a `sembrarDemo` (`seeds/demo/escenario-demo.ts`), que recibe `hoy`:
  el e2e la usa con un día fijo. Todo pasa por los servicios reales dentro de `ejecutarConContexto`; no se escriben filas a mano.
- **Las historias son una invariante** (leche MC > 0 y UN < 0 en cada mes cerrado, azúcar MC < 0, aceite bajo el mínimo, producto
  sin rotación, cambio de régimen en el mes 4). Si cambia una regla de cálculo y el e2e falla, se ajusta `catalogo-demo.ts`
  (precios, costos, cantidades, gastos), no el test. Con el General la VN es el 84 % de lo cobrado: el precio de la leche debe
  dejar `precio × 0,84 > costo` y el gasto mensual (3.600 Bs) debe superar el margen de la leche.
- Cada servicio abre su transacción: un fallo a mitad deja el negocio parcial; se rehace borrando `faro_dev`.
- Reglas que el escenario respeta y que explican su orden: cerrar un mes al llegar el día 1 del siguiente; el cambio de régimen va
  después del cierre del anterior y antes de los documentos del mes; una compra anulable (PPP) es de un producto sin salidas
  posteriores; el stock se lleva en memoria del escenario para no vender más de lo que hay.
- Para el e2e: `crearApp([], { reloj })` y `sembrarDemo(app, app.get(Reloj) as RelojFijo, …)`; ~85 s, con `jest.setTimeout`.
