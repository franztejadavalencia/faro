# Base reutilizada desde SIAP

> Estado: **lista final (tarea A4)**. Fecha: 2026-10-17. Revisado contra el código real de
> `D:\SIAP` (solo lectura). Hallazgos, dependencias y respuestas: `docs/revisiones/A4.md`.
> Decisiones: `docs/decisiones.md` (43 a 51). Arquitectura: `docs/architecture.md`.
> La columna "Tarea" usa la numeración de `docs/tasks.md` tras A5 (decisión 62), corregida en B1.
>
> **A7 (2026-11-15): la referencia pasa a `D:\SIAP-Dev`** (decisión 113). `D:\SIAP` es una versión
> antigua que no se usa. Lo hecho hasta B8 se portó de `D:\SIAP`; lo que falta (F2 en adelante)
> se porta de SIAP-Dev. La comparación archivo por archivo está en `docs/revisiones/A7.md`, y lo
> que SIAP-Dev mejora, en la sección "Mejoras de SIAP-Dev" al final. SIAP-Dev tiene tres repos
> (`siap-backend`, `siap-frontend`, `siap-docs`); sus specs (`siap-docs/specs/SPEC-*.md`) explican
> el porqué de cada cambio.

**Copiar y adaptar, no copiar a ciegas.** Varios archivos dependen de dominios de SIAP que FARO
no tiene (institución, rol operativo, proyecto) o de librerías que FARO no usa (PrimeNG,
notiflix, moment, FontAwesome).

Leyenda:
- **=** portar casi igual;
- **~** portar adaptando (la columna dice qué cambiar);
- **R** reescribir, con SIAP como referencia;
- **✗** no portar.

Rutas relativas a `D:\SIAP-Dev\siap-backend\src` (backend) y `D:\SIAP-Dev\siap-frontend\src\app`
(frontend), salvo que se indique otra cosa. Las filas marcadas "Hecho en B…" se portaron de
`D:\SIAP` con las mismas rutas.

## Reglas al portar

1. **`common/` no importa nada de `seguridad/` ni de módulos de dominio.** En SIAP,
   `common.module.ts` importa `AuthModule`, el guard JWT y el interceptor importan de
   `seguridad/auth/services/token.service`, y `anulacion.util.ts` importa `Usuario`. En FARO el
   guard JWT vive en `seguridad/` y el payload del token se tipa en `common/`.
2. **Auditoría y `id_negocio` dependen de `AuditoriaSubscriber`**, que solo actúa con `save()`.
   Las entidades `BaseEntity` se guardan con `save()`. Un `update()`, `insert()` o
   QueryBuilder sobre esas tablas setea a mano `usuario_modificacion` (en SIAP,
   `usuario.service.changeClave` usa `update()` y pierde la auditoría).
3. **`BaseEntity` conserva su nombre** para que el código portado compile igual. Una regla
   `no-restricted-imports` de ESLint prohíbe importar `BaseEntity` desde `typeorm`.
4. **`PartialType` se importa desde `@nestjs/swagger`**, no desde `@nestjs/mapped-types` (en
   SIAP llega transitivo, sin declarar), para que Swagger documente los DTO de actualización.
5. **Zona horaria única**: se conservan `ZONA_HORARIA = 'America/La_Paz'` (`date.utils`), el
   `extra.options: '-c timezone=…'` de la conexión y el `TZ=UTC` de los unit tests
   (`test/jest-global-setup.js`).
6. **Variables de entorno `DB_*`** (no `DATABASE_*`), CORS con `CORS_ORIGIN` y `listen(PORT)`
   (SIAP escucha en la IP de `HOST_FRONTEND`).
7. **Avisos, confirmaciones y carga** (decisiones 46, 116 y 117; SIAP-Dev ya no usa notiflix,
   SPEC-44): los avisos pasan por **`AvisoService`** (`exito`, `info`, `advertencia`, `error`,
   `errorApi`), dibujado con un componente propio sobre CDK Overlay que apila los avisos (no
   `MatSnackBar` ni `p-toast`); las confirmaciones, por
   `ConfirmacionService.confirmar({ titulo, mensaje, textoAceptar, peligro }): Promise<boolean>`;
   la carga, con indicadores locales (`mat-progress-bar`, botón deshabilitado mientras guarda),
   sin el `CargaService` global de SIAP-Dev.
8. **Sin PrimeNG, moment ni FontAwesome** (decisiones 4 y 34). Antes de copiar un componente se
   buscan imports de `primeng`, `notiflix`, `moment` y `@fortawesome`.
9. **Sin `persona` de SIAP tal cual**: FARO tiene su propia `persona` por negocio
   (decisión 43, `architecture.md` §7). Lo que en SIAP sale de `institucion` (unidad
   organizacional, asignación de personal, rol operativo) no se porta.
10. **SIAP-Dev sigue en Nest 10 (y Angular 20.2) y FARO está en Nest 11** (decisión 79, B2b). El código de SIAP se porta casi
    directo; al copiar una ruta o un middleware se revisan los comodines (`*` → `*splat`) y
    cualquier lectura de `req.query` con corchetes (Express 5, `query parser` simple).

## Backend

### `common/`
| Archivo de SIAP | Cat. | Cambio en FARO | Tarea |
|---|---|---|---|
| `entities/base.entity.ts` | ~ | `strict` (campos con `!`); `timestamptz` en las fechas técnicas (decisión 75); regla 3. Hecho en B2, con barrel `entities/index.ts` | B2 |
| `entities/base-anulable.entity.ts` | ~ | Extiende `BaseNegocioEntity` (nueva); `fecha_anulacion` `timestamptz`. Hecho en B2 | B2 |
| — | nuevo | `base-con-negocio.entity.ts` (sin columna) y `base-negocio-opcional.entity.ts` (nullable) para `persona`, `usuario` y `rol_usuario`: una subclase no puede redeclarar una columna heredada (decisión 81). Hecho en B3 | B3 |
| `services/request-context.service.ts` | ~ | Suma `idNegocio` y `obtenerIdNegocio()`. Hecho en B2 | B2 |
| `subscribers/auditoria.subscriber.ts` | ~ | Pone `id_negocio` del contexto al insertar y rechaza uno distinto; en update rechaza otro negocio y cambiar el `id_negocio` (`architecture.md` §6, decisión 77); sin `any`. Hecho en B2 | B2 |
| `interceptors/contexto-request.interceptor.ts` | ~ | Tipo de payload propio de `common` (`types/payload-token.ts`); suma `idNegocio`. Hecho en B2 | B2 |
| `guards/jwt-auth.guard.ts` | ~ | Pasa a `seguridad/auth/guards/`; valida en cada request el estado del usuario y del negocio y `debe_cambiar_clave` (decisiones 30 y 48). Hecho en B4: en una ruta `@Publico()` no lee el token; también revisa `version_sesion` (decisión 87); `@PermitidoConClaveTemporal()` para el cambio de clave | B4 |
| `decorators/publico.decorator.ts` | = | — | B2 |
| `common.module.ts` | ~ | Sin `imports: [AuthModule]`; los `APP_GUARD` se registran en `seguridad` (B4). Suma `Reloj`, `NegocioRepositoryFactory` y `APP_FILTER`. Hecho en B2 | B2/B4 |
| `dto/anular.dto.ts`, `incluir-anulados.dto.ts`, `motivo.dto.ts`, `notas.dto.ts` | = | Solo `!` por `strict`. Hecho en B2 | B2 |
| `utils/anulacion.util.ts` (+ `anulacion.util.spec.ts`) | ~ | **`conUsuarioAnulacion()` no se porta en B2** (usa `Usuario`): la escribe D8 contra `persona`/`usuario`, con un solo `IN` (**hecho en D8**: `seguridad/utils/usuario-anulacion.ts`, devuelve `nombreCompleto` de la persona en vez del login); se conserva `AHORA_DEL_SERVIDOR`. Spec sin el bloque de esa función. Hecho en B2 | B2 (D8) |
| `utils/date.utils.ts` | ~ | **Sin `fechaHoy()`** (decisión 76): `fechaDe(instante)` pura + `Reloj.hoy()`; `fechaLegible` y `validateDateRange` iguales. Spec nuevo con el proceso en UTC. Hecho en B2 | B2 |
| `utils/math.utils.ts` | R | `redondearMonto` / `redondearCosto` con `Decimal` y `ROUND_HALF_UP` explícito (§5) + spec; no se porta `calcularCostoParcial`. Hecho en B2 | B2 |
| `utils/decimal.transformer.ts` | nuevo | `numeric` ↔ `Decimal` (§5); acepta los operadores de búsqueda (`MoreThan`, `Between`, `In`). Hecho en B2 | B2 |
| `utils/error-message.ts` | R | `getPgErrorCode` se reutiliza en el filtro global (§10); `handleServiceError` no se porta. Hecho en B2. En B9 se suma `describirViolacion` de SIAP-Dev (tabla, restricción y detalle del error de Postgres, **solo en el log**) | B2 (B9) |
| `middleware/id-solicitud.middleware.ts` (SIAP-Dev) | = | **Nº de solicitud** (decisión 114, SPEC-44 D5): `randomUUID()` por pedido, antes de los guards; cabecera `X-Request-Id` expuesta por CORS (`exposedHeaders`). Nunca se toma del cliente | B9 |
| `filters/manejar-error.ts`, `errores.filter.ts` (SIAP-Dev) | ~ | Se fusionan con `ExcepcionesFilter` (decisión 32): se conserva la traducción de Postgres de FARO (23505 y 23503 → 409, 23514 → 400) y se suma el **cuerpo único** de SIAP-Dev (`statusCode`, `message` texto o arreglo, `error`, `idSolicitud`, `metodo`, `ruta` sin consulta); un 500 pide informar el Nº y su detalle va al log con el Nº. El filtro registra todo error ≥ 400 en la bitácora de actividad sin cambiar la respuesta si la escritura falla | B9 |
| `abc/bitacora/` (SIAP-Dev: `bitacora_actividad`, servicio, filtro, controller) | ~ | **Bitácora de actividad** (decisión 115, SPEC-41 D13), además de la `bitacora` de eventos: **con `id_negocio`** (nulo en plataforma), una fila por escritura exitosa y por todo error ≥ 400, sin el cuerpo, `insert` sin esperar. Módulo y opción salen de `PermisoGuard`. Consulta paginada para el dueño (`bitacora.ver`, solo su negocio) con filtro por usuario, módulo, fechas y Nº (completo o 8 caracteres); la de plataforma, en D16. La `bitacora` de eventos gana `id_solicitud` | B9 (plataforma: D16) |
| `interceptors/contexto-request.interceptor.ts` (SIAP-Dev) | ~ | Lo nuevo de SIAP-Dev que se toma: registrar en `finalize` las escrituras exitosas (no `GET`/`HEAD`, estado < 400). Sin la caché de permisos ni `@PermisoEnServicio` (ver la fila de `permiso.service.ts`) | B9 |
| `utils/envio-repetido.util.ts`, `interceptors/envio-repetido.interceptor.ts` (SIAP-Dev) | ~ | **Envíos con clave** (decisión 119, SPEC-51 §6): la venta del POS (y la resumida, decisión 208) acepta una `claveEnvio`; un reenvío con la misma clave devuelve la venta guardada con 200, y la carrera la resuelve un índice único. Se portaron `comoRepetido`, `esRepetido`, `esViolacionDe` y el interceptor tal cual; lo propio de FARO es que un registro que falla por otro motivo (el stock que el envío gemelo ya vendió) también devuelve la venta guardada (decisión 209). Hecho en D10; en D11 lo común pasó a `common/utils/envio-con-clave.ts` y lo usan también la compra y el gasto (decisión 212) | D10 |
| `seguridad/auth/services/permiso.service.ts` (caché de 60 s), `common/permisos/` (`@PermisoEnServicio`, `PERMISOS_MODO`) (SIAP-Dev) | ✗ | Referencia de rendimiento para antes del despliegue. Con la caché, quitar un permiso tarda hasta un minuto en notarse (decisión 87) | — |
| `utils/nombre-unico.util.ts`, `middleware/version-app.middleware.ts`, `interceptors/sigla-completa.interceptor.ts`, `utils/geo.utils.ts` (SIAP-Dev) | ✗ | El índice único y el 409 ya cubren los nombres repetidos (sin la carrera de comprobar antes); el resto es de la app Android o de dominios de SIAP | — |
| `utils/repository.utils.ts` | R | Reemplazado por `NegocioRepository` + `NegocioRepositoryFactory` (§6, decisión 77). Hecho en B2 | B2 |
| — | nuevo | `reloj/` (`Reloj`, `RelojSistema`, `RelojFijo`; decisión 61), `filters/excepciones.filter.ts` (decisión 32), `errors/negocio-incorrecto.error.ts`. Hecho en B2 | B2 |
| `filters/multer-exception.filter.ts` | ✗ | FARO no sube archivos en la preliminar | — |
| `utils/carpeta-archivos.util.ts` (+ spec) | ✗ | Atado a documentos de SIAP | — |

**Tests**: de `common/utils/` solo `anulacion.util` tiene spec en SIAP. B2 escribió los de
`date.utils`, `math.utils`, `decimal.transformer`, `error-message`, `Reloj`, `NegocioRepository`,
`AuditoriaSubscriber`, `RequestContextService` y del filtro de errores, y un e2e de contexto
(`test/contexto.e2e-spec.ts`).

### `seguridad/` y `abc/usuario`, `abc/permiso`
| Archivo de SIAP | Cat. | Cambio en FARO | Tarea |
|---|---|---|---|
| `seguridad/auth/services/token.service.ts` | ~ | Payload `{ idUsuario, idNegocio }`; token temporal de 2FA (P, decisión 50). Hecho en B4 con `versionSesion`, `algorithms: [HS256]` al verificar y rechazo de un token con `proposito`. Token temporal hecho en B5 (`firmarTemporal` / `verificarTemporal`, 5 min, `proposito: '2fa'`, con `versionSesion`) | B4 (token temporal: B5) |
| `seguridad/auth/services/auth.service.ts` | R | Sin rol operativo; 401 (SIAP: `findOneOrFail` + `catch` → 400); respuesta de `architecture.md` §11; `findMenu` y `findPermiso` filtran `id_estado`; nombre con `nombreCompleto(persona)`; registra en `bitacora` (decisión 51). Hecho en B4: `lower(usuario)`, hash ficticio si no existe, bloqueo temporal atómico, `registrarAcceso` (decisión 88); `findMenu`/`findPermiso` pasan a B6 (decisión 91), hecho en B6 con `PermisoService` | B4 (menú y permisos: B6) |
| `seguridad/auth/controllers/auth.controller.ts`, `dto/login.dto.ts` | ~ | `POST /auth/login` (SIAP: `POST /auth`). Hecho en B4, con `POST /auth/cambiar-clave` | B4 |
| `seguridad/auth/types/response-login.interface.ts` | ✗ | Contrato nuevo (§11) | B4 |
| `seguridad/auth/auth.module.ts` | ~ | `JWT_SECRET` desde `ConfigService` (`registerAsync`). Hecho en B4 con `@nestjs/jwt` 11.0.2 (decisión 86); registra `JwtAuthGuard` como `APP_GUARD` | B4 |
| `abc/usuario/entities/usuario.entity.ts` | ~ | `id_persona` a la `persona` de FARO; `id_negocio`; `debe_cambiar_clave`; `totp_secreto` (cifrado), `totp_activo`; índice único global `lower(usuario)` con `id_estado = 1` (decisiones 43, 48 y 50). Hecho en B3 (`BaseNegocioOpcionalEntity`, `totp_secreto` cifrado y `select: false`; `id_rol_usuario` llegó con B6, decisión 85) | B3 |
| `abc/usuario/services/usuario.service.ts` | ~ | Sin `CLAVE_POR_DEFECTO = '1234'`: clave temporal del dueño (mín. 8) y restablecer clave (decisión 48); `findManyByStatus` usa el filtro (SIAP lo ignora); `changeClave` con `save()` (hecho en B4 como `AuthService.cambiarClave`, con el usuario del token, decisión 89); `findAllDetalle` sin `CONCAT`. Hecho en B7 como `UsuarioService` (alta con persona nueva o existente en una transacción, jerarquía de roles, baja lógica; sin `restore`, decisión 102) y `UsuarioClaveService` (restablecer y desbloquear con el actor, reusables desde D16); `update` de SIAP sin reglas es S11 | B4 (`changeClave`) / B7 |
| `abc/usuario/controllers/`, `dto/` (incl. `change-clave.dto.ts`), `types/`, `usuario.module.ts` | ~ | Sin `InstitucionModule`; `PartialType` desde `@nestjs/swagger`. Hecho en B7: `seguridad/usuario/` (`/api/usuarios`) y `seguridad/persona/` (`PersonaService`, `GET /api/personas`) | B4 (`change-clave`: `seguridad/auth/dto/cambiar-clave.dto.ts`, hecho) / B7 |
| `abc/permiso/entities/rol-usuario.entity.ts` | ~ | `id_negocio` (null en plataforma); único `(id_negocio, nombre)`; marca de rol fijo (Dueño) (decisión 44). Hecho en B6: `BaseNegocioOpcionalEntity`, único `(id_negocio, lower(nombre))` con `NULLS NOT DISTINCT` (decisión 99) | B6 |
| `abc/permiso/entities/modulo-sistema.entity.ts`, `opcion-modulo-sistema.entity.ts`, `constants/tipo-modulo-codigo.ts` | = | Catálogo global; filas solo por migración (decisión 45). Hecho en B6, con `codigo` estable, `icono`, `ambito` (`NEGOCIO` \| `PLATAFORMA`), `tipo_modulo` `GRUPO` \| `MENU` en lugar de `route` único, y la tabla de pares válidos `modulo_opcion_sistema` (decisión 99) | B6 |
| `abc/permiso/entities/permiso-rol-usuario.entity.ts` | = | Hecho en B6, con FK compuesta al par válido módulo × opción | B6 |
| `abc/permiso/services/permiso-rol-usuario.service.ts`, su controller y DTO | ~ | Rechaza editar el rol Dueño; matriz módulos × opciones; registra en `bitacora` el cambio de permisos. Hecho en B6 como `RolUsuarioService`: un `PUT` transaccional en lugar del upsert por celda de SIAP, anti-escalada y `CAMBIO_PERMISOS` con el diff en `bitacora` | B6 |
| `abc/permiso/services/modulo-sistema.service.ts` (`findAllArbol`) | ~ | Solo lectura. Hecho en B6: `PermisoService.matrizDelRol` (solo pares válidos) y `menuDelRol` (CTE de SIAP simplificada: hojas con `ver` y sus grupos) | B6 |
| CRUD de módulos, opciones y roles (`*-modulo-sistema.*`, `rol-usuario.*`: controllers, services, DTO) | ✗ / ~ | Módulos y opciones: ✗ (cambian por migración). Roles: ~, el dueño crea roles propios de su negocio. Hecho en B6: `RolUsuarioController` (`/api/roles`) y, sin CRUD de módulos ni opciones, el catálogo por migración | B6 |
| — | nuevo | `@RequierePermiso` y `PermisoGuard` (decisión 38); omitir costos sin `ver_costos` (decisión 49). Hecho en B6: `@RequierePermiso`, `@SoloAutenticado` (denegar por defecto), `PermisoGuard`, `@OmitirSinVerCostos` (decisiones 99 y 100) y `GET /auth/sesion` | B6 |

### Raíz del backend
| Archivo de SIAP (`D:\SIAP\siap-backend\`, portado en B1; en SIAP-Dev, `D:\SIAP-Dev\siap-backend\`) | Cat. | Cambio en FARO | Tarea |
|---|---|---|---|
| `src/main.ts` | ~ | Sin `dotenv` ni `setTypeParser`; Swagger en `/api/docs`; prefijo `/api`; `listen(PORT)`; `CORS_ORIGIN`; `trust proxy` solo si `TRUST_PROXY` lo indica (decisión 51); sin `useStaticAssets` | B1 |
| `src/app.module.ts` (solo la config de TypeORM) | ~ | `synchronize: false`, migraciones, `-c timezone=`, `DB_*`; sin `ServeStaticModule` ni `HttpModule` | B1 |
| `test/jest-global-setup.js` | = | — | B1 |
| `.eslintrc.js` | ~ | + `no-restricted-imports` (regla 3) | B1 |
| `.prettierrc`, `.editorconfig`, `.nvmrc`, `nest-cli.json`, `tsconfig.build.json` | = | `nest-cli.json` sin el bloque `assets` (FARO no tiene `src/assets`) | B1 |
| `.gitattributes` | = | En la raíz del monorepo, no en `faro-backend/` | B1 |
| `tsconfig.json`, bloque `jest` de `package.json` | ~ | `strict: true` (decisión 33); aliases de FARO (§3) | B1 |

### Fuera del inventario (referencia, no se porta)
- `abc/ejecucion-proyecto/utils/fifo.util.ts` (+ spec): FIFO calculado al vuelo, sin persistir
  costo, con `number`. Choca con los asientos inmutables (decisiones 18 y 36). Sirven como
  referencia la técnica de cantidades enteras, la regla "la salida resta su costo real y con
  cantidad 0 el valor es 0" (decisión 29) y el test de propiedades con semilla fija. Qué se
  aprovecha lo decide A5 (2).
- `abc/ejecucion-proyecto/utils/orden-fecha-lote.util.ts`: referencia para A5 (1).
- Todo el resto de `abc/`.

## Frontend

### `core/`
| Archivo de SIAP | Cat. | Cambio en FARO | Tarea |
|---|---|---|---|
| `interceptors/token.interceptor.ts` | ~ | Lee el token de `localStorage` vía `SessionService`. Hecho en F2: solo a pedidos de `environment.apiUrl` y sin pisar una cabecera `Authorization` ya puesta (decisión 123; SIAP-Dev lo pone a todo pedido) | F2 |
| `interceptors/sesion-expirada.interceptor.ts` | ~ | Aviso con `AvisoService` **antes** de cerrar la sesión; excluye `/auth/login` y `/auth/2fa/*`, que responden 401 sin sesión (decisión 123; SIAP-Dev: cualquier URL con `'/auth'`); un 401 limpia el almacenamiento. Como SIAP-Dev (`core/utils/direccion-interna.util.ts`), después del login **vuelve a la pantalla donde venció**, solo si es una ruta interna (empieza con `/` y no con `//`). Sin la rama de SIAP Campo | F2 |
| `guards/auth.guard.ts`, `redirect.guard.ts`, `permiso-rol-usuario.guard.ts` | ~ | + guard que, con `debeCambiarClave`, solo deja entrar a "Cambiar contraseña". Hecho en F2: `permiso.guard.ts` lee el módulo de `data.modulo` (código de `MODULOS`, copia del backend en `shared/constants/modulos.ts`), no del primer segmento de la URL, y sin él deniega (decisión 121); `debe-cambiar-clave.guard.ts` lleva a `/cambiar-contrasena` (decisión 124). No se portan `utils/ruta-modulo.util.ts` ni `ruta-con-id.util.ts` | F2 |
| `models/http/api-error.model.ts` | ~ | Hecho en F2 con el cuerpo de B9 (`idSolicitud`, `metodo`, `ruta`) | F2 |
| `models/auth/response-login.ts` | ✗ | Contrato nuevo (§11). Hecho en F2: `core/models/auth/sesion.model.ts`, espejo de `respuesta-login.dto.ts` | F2 |
| `services/auth/auth.service.ts` | ~ | `POST /auth/login`; paso de 2FA (P). Hecho en F2 con `configurar2fa`, `verificar2fa` (token temporal en memoria), `cambiarClave`, `refrescarSesion` y `cerrarSesion` (decisión 123) | F2 |
| `services/auth/session.service.ts` | R | Contrato nuevo; `localStorage` y cierre de sesión en todas las pestañas con el evento `storage` (decisión 47); se conservan `tieneOpcionModuloSistema`, `puedeVer`/`puedeCrear`/`puedeEditar`/`puedeEliminar` y el estado del sidebar. SIAP-Dev suma `session.service.spec.ts`: se toma su estructura. Lo de varios roles (SPEC-50) y SIAP Campo (SPEC-51) no se porta. Hecho en F2: una sola clave `faro.sesion` con señales, `puedeAnular` y `puedeVerCostos`; otra pestaña con otro usuario → recarga y va a `/` (decisión 122). SIAP-Dev usa `sessionStorage` por pestaña; la regla de pantalla angosta del sidebar llega con `PantallaService` en F4 | F2 |
| `services/auth/seleccion-rol-operativo.service.ts` | ✗ | Decisión 22 | — |
| `services/sistema/msg.service.ts` | ~ | Sin mensajes de dominio de SIAP (Sección, Frente, APU, Plantilla…). Hecho en F2 con los mismos nombres de getter, para portar F3–F6 directo | F2 |
| `services/sistema/aviso.service.ts`, `components/avisos/`, `models/sistema/aviso.model.ts` | ~ | **`AvisoService`** (decisión 116, SPEC-44 D2–D3): misma API (`exito`, `info`, `advertencia`, `error`, `errorApi(error, operacion?)`), error fijo hasta cerrarlo, éxito 5 s, advertencia 8 s, sin repetir un aviso idéntico en 2 s, Nº corto (8 caracteres) y "Copiar" con `Clipboard` de CDK. **Sin `p-toast`**: un `AvisosComponent` propio sobre CDK Overlay que apila los avisos, con tokens `--faro-*` e ícono por tipo. Sin el historial (decisión 118). Hecho en F2: estado en una señal, pausa con el mouse o el foco, tope de 5, z-index encima de los diálogos (decisión 124); el servicio recibe el componente por `COMPONENTE_AVISOS` (`provideAvisos()`) para no importarlo | F2 |
| `utils/aviso.util.ts` (`leerErrorApi`, `tituloPorMetodo`, `numeroCorto`, `textoParaCopiar`) | = | Lee el error de B9 (decisión 114): `message` texto o arreglo, Nº de la cabecera `X-Request-Id` o del cuerpo, `metodo` y `ruta`; `status 0` = "Sin conexión con el servidor". El texto copiado empieza con "FARO", no "SIAP". Hecho en F2; el texto lleva el nombre del usuario (la sesión no trae el login) y el negocio | F2 |
| `services/sistema/aviso-historial.service.ts`, `components/historial-avisos/` | ✗ | Deseable de Fase 3 (decisión 118) | — |
| `services/sistema/carga.service.ts`, `components/cargando/` | ✗ | Sin carga global (decisión 46): bloquea el POS mientras guarda | — |
| `services/sistema/pantalla.service.ts` | = | Cortes `celular` (< 600 px) y `angosta` (< 960 px) con sus señales y el mixin SCSS (SPEC-45 D1); el POS se usa en tableta. Hecho en F3 el servicio, porque lo usa el combobox (decisión 125); el mixin `_pantalla.scss` queda en F4 | F3 (mixin: F4, hecho en `src/styles/_pantalla.scss`) |
| `guards/cambios-sin-enviar.guard.ts` | ~ | `canDeactivate` que confirma antes de salir de un formulario con cambios, con `ConfirmacionService`; para formularios largos y el carrito del POS | F3 |
| `services/sistema/retroceso-dialogos.service.ts`, `directives/` (tabla en celular) | ✗ | Referencia para después (celular), no en F2–F6 | — |
| `guards/solo-campo.guard.ts`, `servidor-editable.guard.ts`, `interceptors/cambios-servidor.interceptor.ts`, `version-app.interceptor.ts`, `utils/app-campo.util.ts`, `servidor-responde.util.ts` | ✗ | App Android sin conexión (SPEC-51) | — |

### `layout/`, `shared/` y `domains/`
| Archivo de SIAP | Cat. | Cambio en FARO | Tarea |
|---|---|---|---|
| `layout/` (layout, header, navbar, sidebar, sidemenu) | ~ | Logo de FARO (SIAP: `assets/images/logos/escudo-letras-negras.png`); Material Symbols en lugar de FontAwesome (`faUser`); "Cerrar sesión" siempre visible en el header (decisión 47); tema M3. Se porta la versión de SIAP-Dev (navbar, sidebar y sidemenu cambiados, `sidemenu.component.spec.ts` nuevo), sin la campana del historial (decisión 118) y con `PantallaService`. Hecho en F4: marca de texto (decisión 149), menú con `ItemMenu` de FARO, layout reducido con clave temporal, «Cerrar sesión» siempre visible (decisiones 151 y 152); mixin en `src/styles/_pantalla.scss` | F4 |
| `layout/boards/` | ✗ | Componente vacío | — |
| `shared/constants/accion.ts` | ~ | Opciones de FARO (decisión 49): `ver`, `crear`, `editar`, `eliminar`, `anular`, `cerrar`, `reabrir`, `ver_costos`. Hecho en F2, con `shared/constants/modulos.ts` (decisión 121) | F2 |
| `shared/permiso/` (modelo y lookup de módulo) | ✗ | FARO no tiene `GET /modulo-sistema`; F6 toma los módulos de `MatrizRolDto` (decisión 126) | — |
| `shared/models/tree-data.model.ts`, `shared/utils/tree-utils.service.ts` | ✗ | Dependen de PrimeNG `TreeTable`; las tablas jerárquicas son `mat-table` planas con sangría por nivel | — |
| `shared/utils/notify.util.ts` (+ spec) | ~ | Lo reemplazan `AvisoService` y `leerErrorApi` (F2); tampoco se porta `extractErrorMessage`: sin usos en SIAP-Dev (decisión 126) | — |
| `shared/utils/resource.util.ts` (+ spec) | ~ | Versión de SIAP-Dev, que ya no usa notiflix; avisa con `AvisoService` | F3 |
| `shared/utils/http-params.util.ts`, `table-filter.util.ts`, `text.util.ts`, `auto-seleccionar.util.ts` (+ spec) | = | — | F3 |
| `shared/pipes/formato-moneda.pipe.ts` | R | Pipe `moneda` (§12): recibe string, signo opcional, sin aritmética. Hecho en F3: cero sin signo, los decimales del string (mín. 2), `'—'` sin valor o inválido (decisión 129) | F3 |
| `shared/pipes/formato-fecha.pipe.ts` | ~ | Locale `'es'` (SIAP: `'en-US'`) y zona del negocio `-0400` para timestamps (decisión 130) | F3 |
| `shared/pages/acceso-denegado/` | ~ | Hecho en F3 con ícono, texto y "Volver al inicio" (SIAP-Dev: un `<p>`); F4 registra la ruta (decisión 132) | F3 |
| `shared/components/chip-editable/` | ~ | Sin dependencias externas; grises con roles de Material | F3 |
| `shared/components/btn/` | ✗ | Sin usos en SIAP-Dev y pinta con la paleta por defecto de Tailwind, que FARO apaga; los botones son de Material (decisión 126) | — |
| `shared/components/combobox/` | = | Versión de SIAP-Dev: cambiada, con `selector/` y **7 specs** (los 3 de SIAP más `combobox-selector`, `-selector-varios`, `-selector-arbol` e `-imagenes`). Hecho en F3 con `combobox-varios`, el árbol y `selector/`, sin `RetrocesoDialogos` ni el selector con imágenes; `-imagenes` queda como `combobox-ayuda.spec` (decisión 125) | F3 |
| `shared/components/notas-dialog/`, `editar-valor-dialog/`, `motivo-dialog/` | ~ | Versión de SIAP-Dev (ya sin notiflix); confirman con `ConfirmacionService` (regla 7). `editar-valor-dialog` con números devuelve texto (decisión 131) | F3 |
| `shared/components/selector-imagenes/`, `foto/` | ✗ | Leen archivos adjuntos; FARO no sube archivos (decisión 125) | — |
| `core/services/sistema/confirmacion.service.ts`, `core/components/confirmar-dialog/` | = | `confirmar({ titulo, mensaje, textoAceptar, peligro }): Promise<boolean>` con un `ConfirmarDialogComponent` de Material: sin límite de texto, con saltos de línea, botón de aceptar en `--faro-perdida` con `peligro` (decisiones 117 y 127, SPEC-44 D6). Reemplaza el `ConfirmDialogComponent` + `confirmar(mensaje): Observable<boolean>` de la decisión 46 | F3 |
| — | nuevo | Buscador de persona con alta en el mismo formulario (decisión 43), sobre el `combobox`. Hecho en F6a (`domains/usuario/usuario-form`) | F6a |
| `shared/components/carga-archivo/`, `mapa-punto/` | ✗ | FARO no sube archivos; `mapa-punto` usa leaflet | — |
| `shared/institucion/`, `shared/proyecto/`, `shared/ciclo-vida/`, `shared/catalogo-base/`, `shared/documento-adjunto/`, `shared/costeo-personal/` | ✗ | Dominios de SIAP | — |
| `domains/login/login.component.ts`, `models/request-status.model.ts` | ~ | Sin notiflix; sin `components/seleccion-rol-operativo/`, servidor ni «continuar sin conexión». Hecho en F4: usuario y clave, `?volverA=`, 2FA pendiente con aviso (decisión 148); sin `request-status.model.ts` (señal `enviando`) | F4 |
| `domains/login/{configurar-2fa,verificar-2fa}`, `shared/components/{qr-enrolamiento,codigos-respaldo}` | ✗ | SIAP-Dev no tiene 2FA: pantallas nuevas de FARO (contrato de `architecture.md` §11). Hecho en F5 | F5 |
| — | nuevo | Registro autoservicio (`domains/registro`, `/registro`) y catálogo de regímenes (`domains/negocio/services/regimen.service.ts`): SIAP-Dev no tiene registro público ni régimen tributario. **V1a hecha**; la configuración del negocio es V1b | V1 |
| — | nuevo | Configuración del negocio (`domains/negocio/`: datos, régimen con historial y cambio, criterio de prorrateo con porcentajes por línea, categorías de gasto): SIAP-Dev no tiene régimen, prorrateo ni categorías de gasto indirecto. **V1b hecha** | V1 |
| — | nuevo | Catálogo (`domains/catalogo/`: líneas y productos con unidad, precio con impuestos incluidos, stock mínimo y stock; proveedores en V2b): SIAP-Dev no tiene catálogo de productos. La paginación usa `Pagina<T>` común (antes `PaginaBitacora`). **V2a y V2b hechas** (proveedores sobre `persona` con buscador compartido con usuarios) | V2 |
| — | nuevo | Inventario (`domains/inventario/`: stock valorado y kardex; ajustes e inventario inicial): SIAP-Dev no tiene inventario valorado, kardex ni ajustes. **V3a y V3b hechas** | V3 |
| — | nuevo | Compras (`domains/compras/`: lista, formulario con `claveEnvio` y detalle con anulación): SIAP-Dev no tiene compras con kardex y asiento. El buscador de producto por línea (`shared/components/buscador-producto/`) se extrajo del formulario de ajustes. **V4 hecha** | V4 |
| — | nuevo | Punto de venta (`domains/ventas/`: POS con búsqueda, carrito, cobro y vuelto, y comprobante imprimible; `shared/utils/clave-envio.util.ts` y `styles/_impresion.scss`): SIAP-Dev no tiene POS. **V5 hecha** | V5 |
| — | nuevo | Ventas (`domains/ventas/`: lista con resumen, venta manual resumida con `claveEnvio` y detalle con anulación): SIAP-Dev no tiene ventas con kardex y asiento. **V6 hecha** | V6 |
| — | nuevo | Gastos (`domains/gastos/`: lista con resumen, alta con `claveEnvio`, detalle con anulación y copia de recurrentes del mes anterior): SIAP-Dev no tiene gastos con asiento ni recurrentes. **V7 hecha** | V7 |
| — | nuevo | Contabilidad (`domains/contabilidad/`: plan de cuentas, libro diario, libro mayor con auxiliar por producto y cuadre del mes; `shared/components/selector-mes/`): SIAP-Dev no tiene libros contables ni cuadre. **V8 hecha** | V8 |
| — | nuevo | Cierre mensual (`domains/cierre/`: meses con su estado, cierre con resumen y reapertura con motivo): SIAP-Dev no tiene cierre contable. **V9 hecha** | V9 |
| — | nuevo | Estado de resultados y ranking (`domains/analisis/`: totales, por línea y por producto, cerrado y preliminar, ranking gana y pierde): SIAP-Dev no tiene análisis de rentabilidad. **V10 hecha** | V10 |
| — | nuevo | Dashboard (`domains/analisis/dashboard/`: evolución mensual con chart.js, este mes contra el anterior y marca del cambio de régimen): SIAP-Dev no tiene tablero de rentabilidad. **V11 hecha** | V11 |
| `domains/usuario/**` (incl. `cambiar-contrasena`) | ~ | Persona de FARO con buscador (no `@institucion`, sin unidad organizacional); clave temporal; restablecer clave; sin notiflix | **F6a hecha** (usuarios, alta con buscador de persona y clave temporal con «Generar»); `cambiar-contrasena`: F4, como página, no diálogo |
| `domains/permiso/components/permiso-rol-usuario/` | R | Matriz módulos × opciones con casillas (`mat-table`); el rol Dueño se muestra de solo lectura (decisiones 44 y 45) | **F6b hecha** (`domains/permiso/matriz-permisos`) |
| `domains/permiso/models/bitacora-actividad*.ts`, `services/bitacora-actividad.service.ts` | ~ | La bitácora de eventos de FARO (`GET /bitacora`) es nueva: `domains/bitacora/` (**F6c hecha**); la de actividad (B9) queda como pestaña posterior | F6c |
| `domains/permiso/components/rol-usuario/` | ~ | Roles del negocio; sin notiflix | **F6b hecha** (`domains/permiso/roles`, `rol-form`) |
| `domains/permiso/components/modulo-sistema/`, `opcion-modulo-sistema/` | ✗ | Módulos y opciones cambian por migración (decisión 45) | — |

### Raíz del frontend
| Archivo de SIAP (`D:\SIAP-Dev\siap-frontend\`) | Cat. | Cambio en FARO | Tarea |
|---|---|---|---|
| `src/app/app.config.ts` | ~ | Sin `providePrimeNG`; `DateFnsAdapter` (`@angular/material-date-fns-adapter`) con locale `es` en lugar de `MomentDateAdapter`; formatos de fecha `dd/MM/yyyy` | F1 |
| `src/main.ts` | ~ | Sin `Notiflix.*.init`; se mantiene `registerLocaleData(localeEs)` | F1 |
| `src/app/app.routes.ts` | R | Solo login, layout, acceso denegado, cambiar contraseña, usuario y permiso | F4 |
| `src/environments/`, `eslint.config.js`, `prettier.config.js`, `.editorconfig` | = | — | F1 |
| `tsconfig.json` | ~ | Ya es `strict: true`; aliases de FARO (§3) | F1 |
| `src/assets/styles/_variables.scss`, `src/styles.scss` | ✗ | Tema M3 y tokens `--faro-*` propios (§12) | F1 |

## Base de datos
- Las tablas de seguridad (`persona`, `usuario`, `rol_usuario`, `modulo_sistema`,
  `opcion_modulo_sistema`, `permiso_rol_usuario`, `usuario_codigo_respaldo`, `bitacora`) y sus
  seeds (admin de plataforma, módulos, opciones) se crean con **migraciones** en FARO. No se
  copian backups `.sql` de SIAP.
- Opciones de permiso de la seed (decisión 49): `ver`, `crear`, `editar`, `eliminar`, `anular`,
  `cerrar`, `reabrir`, `ver_costos`. Los 22 módulos de negocio y 2 de plataforma los definió B6 (decisiones 91 y 99), siguiendo spec §4.
- B9 crea `bitacora_actividad` (con `id_negocio`) y suma `bitacora.id_solicitud` por migración
  (decisión 115).

## Mejoras de SIAP-Dev (A7)

Resumen de lo que SIAP-Dev hace mejor que `D:\SIAP` y FARO adopta. El detalle y lo descartado
están en `docs/revisiones/A7.md` ("Lo que encontré").

| Qué | Spec de SIAP-Dev | En FARO | Tarea |
|---|---|---|---|
| Nº de solicitud por pedido (`X-Request-Id`) | SPEC-44 D5 | Decisión 114 | B9 |
| Formato único de error con Nº, método y ruta, fusionado con la traducción de Postgres de FARO | SPEC-44 D5 | Decisión 114 (ajusta la 32) | B9 |
| Bitácora de actividad (escrituras exitosas y todo error ≥ 400), además de la de eventos | SPEC-41 D13 | Decisión 115, con `id_negocio`; retención antes del despliegue | B9, D14 |
| `AvisoService` único, error fijo, Nº y "Copiar"; avisos apilados sobre CDK Overlay | SPEC-44 D1–D3 | Decisión 116 (ajusta la 34) | F2 |
| `leerErrorApi` | SPEC-44 D5 | — | F2 |
| Regreso a la pantalla donde venció la sesión | — | Solo rutas internas | F2 |
| `ConfirmacionService.confirmar({ …, peligro })` | SPEC-44 D6 | Decisión 117 (ajusta la 46) | F3 |
| `cambiosSinEnviarGuard` | — | — | F3 |
| `PantallaService` (cortes `celular` y `angosta`) | SPEC-45 D1 | Decisión 125 | F3 (mixin: F4) |
| Envíos con clave (idempotencia) | SPEC-51 §6 | Decisiones 119, 208, 209 y 212 | D10 y D11 (hecho) |
| Historial de avisos (campana y panel) | SPEC-44 D4 | Decisión 118: deseable | Fase 3 |

## Referencias de CONTROLADOR

`D:\CONTROLADOR` se revisó en el chat de revisión de A4 (solo lectura). Lo que se toma como idea:

- **Autenticación en 2 pasos (TOTP).** Revisada en la rama `dev` de CONTROLADOR
  (`src/auth/services/auth.service.ts`, `controllers/auth.controller.ts`, `dto/mfa-*.dto.ts`,
  `interfaces/login-response.interface.ts`; usa `otplib`, `@nestjs/jwt` y `passport-jwt`).
  **Se toma como referencia de diseño, no se copia**, porque tiene fallas de seguridad graves.
  - **Lo que se adopta:**
    - Login con **estados explícitos**: `SUCCESS`, `PENDING_SYNC` (falta configurar la 2FA) y
      `VERIFY_TOKEN` (falta el código). En FARO: `OK`, `CONFIGURAR_2FA` y `VERIFICAR_2FA`.
    - **Enrolamiento forzado en el login**: si la 2FA es obligatoria y el usuario aún no tiene
      secreto, el login le muestra el código QR (URI `otpauth://` con `keyuri`, emisor
      `APP_NAME` = "FARO") y la activa al confirmar el primer código.
    - **Bloqueo por intentos fallidos** (`login_attempts`, estado `BLOQUEADO`) y mensaje
      genérico "Credenciales inválidas".
    - Registro en la bitácora de la verificación 2FA.
    - El guard JWT revisa el estado del usuario en cada request (FARO ya lo tiene, decisión 30).
  - **Lo que NO se repite (fallas encontradas):**
    1. `POST /auth/mfa/verify` es público y solo pide `idUser` + código: **se salta la
       contraseña**. Con el id de un usuario, basta adivinar el código de 6 dígitos, y no hay
       límite de intentos en esa ruta.
    2. `POST /auth/mfa/activate` es público, recibe `idUser`, `secret` y código del cliente y
       **no verifica que el usuario aún no tenga 2FA**: cualquiera puede poner su propio secreto
       en la cuenta de otro y recibir su JWT (toma de cuenta sin contraseña).
    3. El secreto se guarda en texto plano y viaja ida y vuelta por el cliente.
    4. El bloqueo tras 3 fallos es **permanente** hasta que intervenga un admin: cualquiera que
       conozca nombres de usuario puede bloquear todas las cuentas.
    5. "Cuenta bloqueada" se responde antes de verificar la clave: revela que el usuario existe.
    6. Sin códigos de respaldo ni protección contra reusar el mismo código dentro de su ventana
       de 30 s.
    7. Rol fijo `'Administrador'` en el JWT y variables globales en `globalThis`.
  - **En FARO** (decisiones 50 y 53):
    - Tras la contraseña correcta, la API emite un **token temporal** (JWT de 5 min con
      `proposito: '2fa'`, firmado con `JWT_SECRET`) que el guard solo acepta en
      `POST /api/auth/2fa/configurar` y `POST /api/auth/2fa/verificar`. Ninguna ruta de 2FA
      recibe `idUsuario` del cliente: el usuario sale del token temporal.
    - **El secreto nunca viaja de vuelta**: al configurar, el backend lo genera, lo guarda
      **cifrado** como pendiente (`totp_secreto`, `totp_activo = false`) y solo envía el QR y
      la clave para escribirla a mano. Al confirmar el primer código pasa a
      `totp_activo = true`. Configurar solo se permite si `totp_activo = false`.
    - Fallos de contraseña y de código cuentan juntos en `usuario.intentos_fallidos`.
    - **Bloqueo temporal**, no permanente: 5 fallos seguidos → `bloqueado_hasta = ahora +
      15 min`; el admin o el dueño pueden desbloquear antes. El mensaje es siempre
      "Credenciales inválidas" y no revela si la cuenta existe o está bloqueada (el motivo va a
      la bitácora).
    - **Antirreúso**: se guarda `totp_ultimo_paso` y se rechaza un código de un paso ya usado.
      Tolerancia de ±1 paso (30 s) por desfase de reloj.
    - **Códigos de respaldo**: 10, de un solo uso, mostrados una vez al activar y guardados con
      hash (`usuario_codigo_respaldo`).
    - Paquetes (hecho en B5, decisión 94): `@otplib/totp`, `core`, `uri` y `plugin-crypto-node`
      13.5.0 por separado, con `@scure/base` 1.2.6 (el paquete `otplib` arrastra dependencias solo
      ESM que Jest 29 no carga; CONTROLADOR usa `otplib` 13.x), y `qrcode` 1.5.4: el backend
      genera la imagen (PNG en data URL) y entrega también la URI.
- **Bitácora de acciones** (`logs` de CONTROLADOR: usuario, IP, acción, URL, método, user
  agent). Se adopta en la **preliminar** como `bitacora` por negocio (decisión 51), para eventos
  de seguridad y de negocio sensibles: login correcto y fallido, cambio y restablecimiento de
  clave, cambio de permisos, anulaciones, cierre y reapertura de mes, cambio de régimen. Es de
  solo inserción. La obtención de IP de `logger-action.decorator.ts` (`x-forwarded-for`,
  `x-real-ip`, …) sirve, pero esas cabeceras solo se leen si la app corre detrás de un proxy
  confiable (`trust proxy` configurado); si no, se usa `request.ip`, porque el cliente puede
  falsificarlas.
- **Permisos como matriz de booleanos** (`permissions`: `can_create`, `can_read`, `can_update`,
  `can_delete`, `can_restore` por rol × módulo). Confirma la pantalla en matriz (decisión 45).
  FARO mantiene el catálogo de opciones de SIAP (decisión 49) porque necesita opciones propias
  (`anular`, `cerrar`, `ver_costos`).
- **Papelera con restauración** (`deleted_at`, `findAllTrashed`, `restore`). FARO ya tiene baja
  lógica (`id_estado`) y anulación. "Reactivar" un catálogo dado de baja queda como mejora, sin
  pantalla de papelera en la preliminar.
- **`autocomplete-object`** (frontend): **no se usa**. El buscador de persona (decisión 43) y
  toda búsqueda en listas se hacen con el `combobox` de SIAP.
