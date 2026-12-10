# Tareas

Formato: `- [ ] ID · descripción · criterio de "listo"`. Una tarea = una sesión = un commit.
Niveles de `spec.md`: P = versión preliminar, P+ = deseable en la preliminar, C = versión completa.

## Fase 0: Análisis (Opus, flujo de revisión, sin código)
- [x] A1 · Escribir `docs/spec.md` (qué es FARO, usuarios, módulos) · aprobado por mí
- [x] A2 · Cerrar decisiones 3, 4 y 5 de `docs/decisiones.md` · tabla actualizada
- [x] A3 · Escribir `docs/architecture.md` (versiones, carpetas, convenciones de naming,
        manejo de errores, auth, **módulo contable**: entidades `cuenta`, `asiento`,
        `asiento_detalle` con `producto_id` auxiliar, servicio que genera el asiento dentro
        de la misma transacción que el documento, historial de régimen) · aprobado por mí
- [x] A4 · Revisar `docs/base-desde-siap.md` leyendo el código real de SIAP y corregir el
        inventario (dependencias ocultas) · lista final
- [x] A5 · Desglosar Fase 1 y Fase 2 en tareas pequeñas en este archivo. Resolver antes, en
        `docs/revisiones/A5.md`:
        (1) orden de fechas del inventario: documentos que mueven stock con fecha no anterior
        al último movimiento de la sucursal (como `validarOrdenFechaLote` de SIAP para lotes)
        y fecha del movimiento y del asiento de una anulación (resuelto por producto y
        sucursal, decisiones 54 y 55);
        (2) costo persistido al registrar (lo exige el asiento inmutable) frente al cálculo
        FIFO al vuelo de SIAP (`ejecucion-proyecto/utils/fifo.util.ts`): qué se porta;
        (3) datos para la defensa: `fecha_inicio` del negocio en el pasado, seed de
        demostración que registra meses pasados en orden por los servicios reales y cierra
        cada mes, y reloj inyectable para los tests · cerrada 2026-10-17 (decisiones 54 a 63)
- [x] A6 · Aprobar el mockup de dashboard y POS (identidad visual, decisión 23) · aprobado
        2026-10-17 (canvas "FARO · Dashboard y POS"); paleta y tipografía fijadas en A3
- [x] A7 · Cambiar la referencia de solo lectura de `D:\SIAP` a **`D:\SIAP-Dev`** y comparar lo
        portado (bitácora de actividad, Nº de solicitud, errores, avisos, confirmaciones,
        herramientas compartidas) · `CLAUDE.md`, la guía y `base-desde-siap.md` apuntan a
        SIAP-Dev; las mejoras aceptadas tienen tarea; `pendientes-siap.md` revisado contra
        SIAP-Dev. Solo documentación, antes de F2 · cerrada 2026-11-15 (decisiones 113 a 119;
        crea B9; S2, M1 y M5 resueltos en SIAP-Dev)

Desglose de Fase 1 y Fase 2 hecho en A5 (`docs/revisiones/A5.md`, decisiones 54 a 63).
Criterio común a toda tarea de Fase 1 y 2 (no se repite en cada línea): tests y lint en verde,
Swagger al día y paso 4 del flujo de revisión. "(Opus)" al final de la descripción = se hace
con Opus (decisión 63); el resto, con Sonnet.

## Fase 1: Esqueleto (Sonnet; "(Opus)" donde se indica)
Backend (B) y frontend (F). Pueden avanzar en paralelo cuando haya contrato.

- [x] B1 · Crear `faro-backend`: Nest CLI, `ConfigModule` (`.env.*`), TypeORM con
        `synchronize: false` y CLI de migraciones, `-c timezone=`, Swagger en `/api/docs`,
        prefijo `/api`, CORS, ESLint (+ `no-restricted-imports` de `BaseEntity`), Prettier,
        `.npmrc save-exact`, `.env.example` (incluye `TOTP_CLAVE_CIFRADO`, `TRUST_PROXY`,
        `CORS_ORIGIN`), Jest unit + e2e contra `faro_test` con `TRUNCATE` entre suites ·
        `start:dev` levanta; `/api/docs` responde; `migration:run` corre en vacío; un e2e de
        humo pasa contra `faro_test` · cerrada 2026-10-17 (decisiones 64 a 73)
- [x] B2 · Portar `common/` (`base-desde-siap.md`): entidades base + `BaseNegocioEntity`,
        `RequestContextService` con `idNegocio`, `AuditoriaSubscriber`, `@Publico`, DTOs,
        `anulacion.util`, `date.utils`, `Reloj`/`RelojFijo` (decisión 61), `math.utils` con
        `Decimal`, `decimal.transformer`, `NegocioRepository`, filtro global de errores · specs
        de utils, transformer, `Reloj`, `NegocioRepository` y filtro (23505→409, 23514→400,
        resto→500) en verde · cerrada 2026-10-17 (decisiones 74 a 78; subió `typeorm` a
        0.3.31, decisión 74)
- [x] B2b · Subir a Nest 11 (decisión 79): `@nestjs/common`, `core`, `platform-express` y
        `testing` 11.2.x; `@nestjs/config` 4, `@nestjs/swagger` 11, `@nestjs/typeorm` 11,
        `@nestjs/cli` y `schematics` 11; `@types/express` 5. Revisar Express 5 (comodines de
        ruta `*` → `*splat`, `path-to-regexp` 8, `query parser`) y el orden de lectura de
        variables en `config` 4; versiones exactas y anotadas en `architecture.md` §1; S6 de
        `pendientes-siap.md` con los números nuevos · `lint`, `test`, `build`, `migration:run`
        (`:test`) y `test:e2e` en verde; `start:dev` levanta, `/api/salud` y `/api/docs`
        responden; `npm audit --omit=dev` con 2 o menos (solo `js-yaml` de `@nestjs/swagger`)
- [x] B3 · `negocio` mínimo (id, nombre, estado) + `persona` + `usuario` (con las columnas
        `totp_*` y `usuario_codigo_respaldo` de la decisión 50) + `bitacora` (con trigger de solo
        inserción) + migraciones + seed del admin de plataforma (`npm run seed:admin`, clave
        desde `.env`) + bases `BaseConNegocioEntity` / `BaseNegocioOpcionalEntity` en `common/`
        (decisión 81) · migraciones suben y bajan; e2e: el trigger rechaza UPDATE/DELETE en
        `bitacora`; el índice `lower(usuario)` rechaza un duplicado global · cerrada 2026-10-17
        (decisiones 80 a 85)
- [x] B4 · Auth: `POST /api/auth/login` (respuesta de `architecture.md` §11 con `estado`), JWT,
        `JwtAuthGuard` en `seguridad/` (estado de usuario y negocio, `debe_cambiar_clave` →
        403), cambio de clave, bloqueo temporal (decisión 53), bitácora de login (Opus) · e2e: login
        OK, 401 con clave mala, bloqueo al 5.º fallo y desbloqueo pasados los 15 min (el e2e
        escribe `bloqueado_hasta` en el pasado: es seguridad, usa la hora real), 403 con
        `debe_cambiar_clave`, usuario desactivado y negocio suspendido → 401. Incluye además (de la
        revisión de B3): (1) los métodos de `NegocioRepository` devuelven el 403 sin `idNegocio` como
        **promesa rechazada**, no como excepción síncrona (unit: `find()` sin contexto rechaza);
        (2) `ADMIN_CLAVE` vacía en `.env.example` (un valor de ejemplo copiado a un `.env` real
        sería una clave conocida); (3) en `architecture.md` §2, pendiente del despliegue: hoy
        `seed:admin` fija `NODE_ENV=development`, usa `ts-node` y el glob `src/**/*.entity.ts`, así
        que no corre en producción ni prueba el `debe_cambiar_clave = true` (decisión 82) · cerrada
        2026-10-18 (decisiones 86 a 93; `@nestjs/jwt` 11.0.2, `version_sesion`)
- [x] B5 · 2FA TOTP (decisión 50): `/auth/2fa/configurar` y `/verificar` con token temporal,
        secreto cifrado, URI `otpauth://` y QR (PNG en data URL desde el backend), códigos de
        respaldo con hash, antirreúso `totp_ultimo_paso`, obligatoria para el admin; instalar y
        anotar `otplib` y `qrcode` (Opus) · e2e del flujo completo generando códigos con `otplib`;
        reúso de un paso rechazado; un token temporal no sirve en otras rutas; un código de
        respaldo sirve una sola vez · cerrada 2026-10-18 (decisiones 94 a 98; `@otplib/*` 13.5.0
        por separado, `@scure/base` 1.2.6, `qrcode` 1.5.4)
- [x] B6 · Permisos: `modulo_sistema`/`opcion_modulo_sistema` por migración (opciones de la
        decisión 49; módulos de spec §4), `rol_usuario` por negocio con Dueño fijo (hereda de
        `BaseNegocioOpcionalEntity`) y el rol de plataforma, `usuario.id_rol_usuario` (asigna el
        rol al admin y recién entonces `NOT NULL` + FK, decisión 85), `permiso_rol_usuario`, menú
        por rol, `@RequierePermiso` + `PermisoGuard`, utilidad para
        omitir costos sin `ver_costos` · e2e: menú por rol; 403 sin permiso; no se puede editar
        el rol Dueño; una respuesta de prueba omite el costo sin `ver_costos` · cerrada
        2026-10-18 (decisiones 99 a 101; incluye las rutas `/api/roles` y `GET /auth/sesion`)
- [x] B7 · Usuarios del negocio: CRUD de empleados sobre `persona` (buscar o crear), clave
        temporal, restablecer clave y desbloquear (dueño → empleados; admin → dueño: ver D16), bitácora;
        **consulta de la bitácora del negocio** para el dueño (filtro por usuario, evento y
        fecha); **2FA opcional del dueño** (decisión 97), con sesión: activar (configurar +
        primer código), desactivar con clave + código y regenerar códigos de respaldo; activar y
        desactivar suben `version_sesion` · e2e: alta con persona nueva y existente; restablecer
        deja `debe_cambiar_clave`; la consulta de bitácora filtra y solo muestra eventos del
        negocio; **aislamiento A/B** (B no ve ni referencia usuarios, personas ni bitácora de A);
        el dueño activa la 2FA y el próximo login pide `VERIFICAR_2FA`; desactivar sin el código
        correcto se rechaza; el admin no puede desactivar la suya. **Anti-escalada** (decisión
        99): asignar un rol a un usuario exige que el rol del editor tenga todos los permisos del
        rol asignado, y nadie cambia su propio rol; e2e: un empleado con `usuarios.editar` no se
        asigna ni asigna a otro un rol con más permisos que el suyo · cerrada 2026-10-18
        (decisiones 102 a 105; restablecer y desbloquear quedan como operaciones con actor en
        `UsuarioClaveService`, la ruta del admin es de D16; la 2FA del dueño pide clave también
        para configurar)
- [x] B8 · Parches de seguridad del backend por el audit del 2026-11-15 (8 hallazgos: 3 altas,
        5 moderadas, sin cambio de código desde B7): `@nestjs/*` 11.2.10 (`multer` 2.5.0),
        `@nestjs/swagger` 11.4.8 (`js-yaml` 5.5.0), `body-parser` 2.4.0 en el lockfile y
        `glob`/`minimatch` de `typeorm` según la revisión · `npm audit --omit=dev` en 0 (o lo
        aceptado en la revisión); `lint:check`, `test`, `build`, `test:e2e` y
        `migration:show:test` en verde. Solo backend · cerrada 2026-11-15 (decisiones 111 y
        112; `overrides` de `glob` 14.0.6 bajo `typeorm`, audit de producción en 0; S13 en
        `pendientes-siap.md`)
- [x] B9 · Nº de solicitud y error único (decisión 114) y bitácora de actividad por negocio
        (decisión 115), desde SIAP-Dev (SPEC-44 D5, SPEC-41 D13), **antes de F2**: middleware
        `X-Request-Id` (expuesto por CORS), filtro fusionado con la traducción de Postgres,
        `describirViolacion` en el log, `bitacora_actividad` con `id_negocio` (escrituras
        exitosas y todo error ≥ 400, sin cuerpo, `insert` sin esperar), `bitacora.id_solicitud`,
        `GET` paginado del dueño; actualiza `architecture.md` §10 · e2e: todo error trae
        `idSolicitud` igual a la cabecera; un 403 y un 404 quedan en la bitácora de actividad;
        un fallo al escribir la bitácora no cambia la respuesta; el dueño A no ve la actividad
        de B · cerrada 2026-11-15 (decisión 120; actividad al `finish` de la respuesta, con
        el estado real; e2e `actividad`)
- [x] F1 · Crear `faro-frontend`: Angular CLI, Material con tema M3 de FARO, tokens `--faro-*`,
        Tailwind 4 sin preflight, Manrope, `DateFnsAdapter` `es`, ESLint, Prettier,
        `.npmrc save-exact` · `npm start` levanta una página con el tema; build y lint sin
        errores · cerrada 2026-11-15 (decisiones 106 a 110; Angular 20.3.35, audit de
        producción en 0)
- [x] F2 · Portar `core/`: interceptors (token, sesión expirada), guards (auth, redirect,
        permiso, `debeCambiarClave`), `SessionService` reescrito (`localStorage`, evento
        `storage`), `AuthService` (login con `estado`), `api-error`, `msg.service`, `accion.ts`
        de FARO; desde SIAP-Dev (A7): `AvisoService` sobre CDK Overlay (decisión 116),
        `leerErrorApi` (lee el error de B9), regreso a la pantalla donde venció la sesión (solo
        rutas internas) · build sin errores; specs de `SessionService`, guards, `AvisoService`
        (apila, error fijo, sin repetir en 2 s) y `leerErrorApi` en verde · cerrada 2026-11-22
        (decisiones 121 a 124; sesión en `faro.sesion`, permisos por `data.modulo`, 82 specs)
- [x] F3 · Portar `shared/`: `combobox`, `btn`, `chip-editable`, pipes `moneda` (reescrito) y
        `formatoFecha`, utils, `ConfirmacionService` + `ConfirmarDialogComponent` (decisión
        117), `cambiosSinEnviarGuard`, `notas-dialog`, `editar-valor-dialog`, `motivo-dialog`,
        `acceso-denegado`, todo desde SIAP-Dev · specs portados (combobox ×7, resource,
        auto-seleccionar) y nuevos (`moneda`, `confirmar` con `peligro`) en verde · cerrada 2026-11-22
        (decisiones 125 a 132; sin `btn`, `shared/permiso/` ni `extractErrorMessage`; `PantallaService`
        adelantado de F4; 229 specs)
- [x] F4 · Layout (sidebar con menú, header con "Cerrar sesión", logo FARO) + login + cambiar
        contraseña (forzado) + acceso denegado, con la identidad del mockup; layout desde
        SIAP-Dev con `PantallaService` (cortes `celular` y `angosta`) · login real contra
        B4; con `debeCambiarClave` solo deja entrar a cambiar contraseña; cerrar sesión en una
        pestaña cierra las demás · cerrada 2026-11-29 (decisiones 148 a 154; incluye `seed:dueno` en el
        backend para la prueba manual)
- [x] F5 · Pantallas 2FA: configurar (QR + primer código + códigos de respaldo una sola vez) y
        verificar (código o respaldo) dentro del login · flujo completo contra B5 con una app
        TOTP real
        · cerrada 2026-12-08 (decisiones 249 a 251: paso propio del login sin rutas nuevas, códigos de respaldo
        con copiar, descargar y casilla obligatoria, piezas compartidas para F6; la prueba con la app real la hace
        el usuario tras reiniciar `faro_dev`, pasos en `docs/revisiones/F5.md`)
- [x] F6 · (partida en F6a, F6b y F6c por la respuesta 1 de `docs/revisiones/F6.md`; se aplican una por vez, A2)
- [x] F6a · Pantallas de **usuarios**: lista con filtro de estado y buscador, alta con buscador de persona y
        persona nueva en el mismo formulario, clave temporal (escribirla o «Generar»), editar, restablecer
        clave, desbloquear y dar de baja · CRUD funcional contra B7; la fila propia, el Dueño y los dados de
        baja sin acciones · hecha 2026-12-08 (decisiones 252 a 254), a la espera de su revisión
- [x] F6b · Pantallas de **roles y permisos**: lista y CRUD de roles propios, matriz módulos × opciones
        (`mat-table`, Dueño y rol propio de solo lectura, casillas sin permiso deshabilitadas por la
        anti-escalada) · contra B6. De la revisión de F6a: mover `clave-temporal.util.ts` (y su spec) de
        `domains/usuario/utils` a `shared/utils`, para que `shared/components/clave-temporal` no importe de
        un dominio · hecha 2026-12-08 (decisiones 255 y 256; el generador ya está en `shared/utils`), a la
        espera de su revisión
- [x] F6c · **Bitácora del negocio** (filtros por usuario, evento y fecha, con etiquetas en español y el
        código como respaldo; al cerrar se compara a mano con `EVENTOS_BITACORA`) y **2FA del dueño** en
        `/cuenta/seguridad` con «Seguridad de la cuenta» en el menú de cuenta solo para el Dueño (activar con
        QR y códigos, desactivar, regenerar; decisión 97) · bitácora filtrable contra B7; 2FA del dueño contra
        B7. De la revisión de F5: activar y desactivar la 2FA responden el **token nuevo** (suben
        `version_sesion`): se guarda la sesión **antes** de mostrar los códigos (`CodigosRespaldoComponent` y
        `QrEnrolamientoComponent` de F5), o el siguiente 401 cierra la sesión y los códigos se pierden; spec
        del caso · hecha 2026-12-08 (decisiones 257 a 259), con F6 cerrada; la prueba manual con la app TOTP y
        las pantallas queda a cargo del usuario (pasos en `docs/revisiones/F6.md`)
- [ ] (sin fecha, solo si la demo lo pide) Backend · **reactivar usuario**: `POST /usuarios/:id/reactivar` y su
        botón en «Dados de baja» (hoy se crea un usuario nuevo sobre la misma persona; respuesta 4 de F6)
- [ ] (posterior) **Bitácora de actividad** como pestaña de la bitácora (`GET /bitacora/actividad`, B9): filtros
        de usuario, módulo, fechas y Nº de solicitud (respuesta 5 de F6)

## Fase 2: Dominio de FARO (Sonnet; "(Opus)" donde se indica)
Backend `D` (dominio) y frontend `V` (vistas) (decisión 62). Cada V va después de su D.

- [x] D1 · Plataforma: `negocio` completo (`fecha_inicio` fija, decisión 59; valuación fija;
        prorrateo), `sucursal` principal, `regimen_tributario` (seed), `negocio_regimen`,
        `periodo` a demanda con reglas de fecha (decisiones 39 y 59, con `Reloj`),
        `correlativo` · unit de validación de fechas con `RelojFijo`; e2e: un documento de
        prueba crea el periodo; rechazo en mes cerrado, futuro o antes de `fecha_inicio` · cerrada
        2026-11-22 (decisiones 140 a 147; piso por el último mes cerrado, correlativo por `upsert`,
        `GET`/`PATCH /api/negocio` y catálogo de regímenes; inicialización en
        `plataforma/utils/negocio-inicial.ts` para D2)
- [x] D2 · Plan de cuentas semilla (spec §5.8) + `categoria_gasto` con subcuenta `5.2.1.NN` +
        `POST /api/registro` en una transacción (con `fecha_inicio`) + cambio de régimen (día 1
        de mes abierto, bitácora) · e2e: el registro crea negocio, sucursal, régimen, plan,
        categorías, roles, persona, usuario, correlativos y primer periodo (mes de
        `fecha_inicio`); si algo falla no queda nada · cerrada 2026-11-29 (decisiones 156 a 163;
        `cuenta` y `categoria_gasto` nacen aquí, endpoints de categorías, `@nestjs/throttler` solo en
        `/registro`, registro sin revelar correos, `seed:dueno` por `RegistroService`)
- [x] D3 · Diseño del esquema de dominio de la Fase 2 (Opus, sin código): catálogo, inventario,
        documentos, contabilidad y cierre, con columnas, bases, `CHECK`s, FK compuestas con
        `id_negocio`, índices y la tarea que crea cada tabla; nuevo orden de D3 a D13 · cerrada
        2026-12-05 (decisiones 165 a 180; diseño en `architecture.md` §7 y §8; tablas propuestas
        en celeste en `faro-docs/db.drawio`; renumeración en la tabla de abajo)
- [x] D4 · Catálogo backend: `linea`, `producto`, `proveedor` sobre `persona` y
        `prorrateo_linea` (tablas, servicios y rutas; el `PUT` de porcentajes exige que sumen 100 y
        rige en el próximo cierre, decisiones 143 y 175) · e2e de **aislamiento A/B** (decisión 30):
        B no lista, no obtiene ni referencia productos ni proveedores de A · cerrada 2026-12-05
        (decisiones 181 a 186; la FK compuesta de `proveedor` y `uq_persona_negocio` nacen aquí; sin
        `ver_costos`, pasa a D7; `/api/negocio/prorrateo-lineas`; persona jurídica)
- [x] D5 · Esquema del núcleo (decisión 166): `BaseInmutableNegocioEntity` y `NegocioRepository`
        para las tres bases (decisión 168); `uq_<tabla>_negocio` en `sucursal`,
        `usuario`, `periodo` y `categoria_gasto` (el de `persona` lo creó D4, decisión 181), y `uq_cuenta_referencia`; `existencia`, `lote`,
        `kardex_movimiento`, `ajuste_inventario`, `compra`, `venta` y `gasto` con sus detalles,
        `asiento` y `asiento_detalle`, con `CHECK`s, FK compuestas (decisión 169) y triggers
        (`fn_solo_insercion` en detalles, kardex y asientos; `fn_documento_solo_anulacion` en
        cabeceras, decisión 174; `fn_asiento_cuadrado` diferido, decisión 171); entidades sin
        servicios (Opus) · `migration:generate` sin cambios; e2e de cada `CHECK`, de las FK
        compuestas entre dos negocios y de cada trigger; e2e del redondeo de
        `ck_existencia_promedio` con un empate (valor 1,00 y cantidad 32 → 0,0313, decisión 179) ·
        cerrada 2026-12-05 (decisiones 188 y 189; el subscriber audita la base inmutable;
        `hayDocumentosDesde` completado aquí, ya no en D9 a D11)
- [x] D6 · Contabilidad: `desglosarImpuestos` con mayor resto (decisiones 172 y 173),
        constructores puros (spec §5.9) con `unirAsientos` (decisión 170),
        `AsientoService.registrar`, `revertir` (fecha de la decisión 55) y `delDocumento` (plan
        en `docs/revisiones/D3.md` §9) (Opus) · unit: cada fila de spec §5.9 + casos con
        centavos + mayor resto con muchas líneas chicas; e2e: el trigger rechaza UPDATE/DELETE;
        un asiento descuadrado → 500 y no queda nada; un asiento se revierte una sola vez;
        aislamiento A/B · cerrada 2026-12-05 (decisiones 191 a 193: un documento de valor cero no
        tiene asiento, el mayor resto nunca deja un neto negativo, `revertir` con el orden de §9)
- [x] D7 · Inventario núcleo: `valuacion.ts` puro PPP/PEPS (decisión 58) y el servicio de
        `existencia` (con `fecha_ultimo_movimiento`), `lote` y `kardex_movimiento`; regla de orden
        por producto y sucursal (decisión 54); **`ver_costos`** (decisión 182): el catálogo de
        productos devuelve costo promedio, valor y stock con `@OmitirSinVerCostos` (decisión 100);
        desactivar un producto con existencia exige ajustarla antes (decisión 183) (Opus) · unit:
        secuencia que termina en stock 0 y
        valor 0,00 (PPP y PEPS) + test de propiedades con semilla; la regla de orden rechaza
        una fecha anterior al último movimiento del producto · cerrada 2026-12-05 (decisiones 194 a
        198: salidas vigentes para anular una entrada, la reversión del kardex
        —`bloquearParaAnular`, `revertirMovimientos`— entra aquí, tope de la salida, el catálogo
        omite costo y valor sin `ver_costos`, un producto desactivado no se mueve)
- [x] D8 · Inventario inicial y ajustes (`ajuste_inventario`) con kardex y asiento; anulación
        con `InventarioService.bloquearParaAnular` y `revertirMovimientos` (D7, decisión 195);
        kardex por producto y stock valorado con aviso de mínimo; el
        inicial en tandas, y un producto una sola vez en un inicial vigente (decisión 178);
        incluye `conUsuarioAnulacion` contra `persona`/`usuario`, con un solo `IN` (no se portó
        en B2); la anulación bloquea la cabecera antes de calcular su fecha, y un `null` de
        `delDocumento` se comprueba rearmando el construido (decisión 191; vale también para D9 a
        D11); D8 a D10 calculan la fecha de la anulación con `bloquearParaAnular` (su 400 trae el
        mensaje de spec §7, decisión 195) antes de `AsientoService.revertir` (revisión del cierre
        de D6) (Opus) ·
        e2e: inventario inicial → asiento Inventario/Capital con fecha `fecha_inicio`; dos
        iniciales en tandas; el mismo producto en un segundo inicial vigente → 400; merma y
        sobrante; anulación con asiento inverso; kardex con saldos correctos · cerrada 2026-12-05
        (decisiones 199 a 203: el conteo con la cantidad contada, `valuarSalida` antes de la línea,
        el costo vigente o 400, el inicial no entra tras otros movimientos, `ANULACION_DOCUMENTO`)
- [x] D9 · Compras con kardex y asiento (con y sin factura, por régimen, medio de pago,
        proveedor opcional, decisión 177), anulación solo sin salidas posteriores (decisión 56)
        (Opus) · e2e: compra General con factura (87/13), Simplificado (100); anulación OK y
        anulación rechazada tras una venta · cerrada 2026-12-06 (decisiones 204 y 205: cantidad e
        importe por línea, sin `ver_costos` no sale ningún monto)
- [x] D10 · Ventas: venta del POS y venta manual resumida, costo PPP/PEPS, "no sin stock",
        comprobante interno, anulación (decisión 55), listado por día, mes y empleado
        (`venta.id_usuario`); la venta del POS con `claveEnvio` (decisión 119) (Opus) · e2e: un
        reenvío con la misma clave devuelve la venta guardada con 200 y no duplica stock ni
        asientos;
        e2e: venta General (un asiento con venta y costo, decisión 170), Simplificado; venta sin
        stock rechazada; anulación repone stock y lotes exactos; anulación rechazada si su fecha
        caería en otro mes · cerrada 2026-12-06 (decisiones 206 a 209: el POS con el precio del
        catálogo, la resumida con cantidad e importe y `claveEnvio`, el reenvío por usuario y tipo
        y la carrera con el stock)
- [x] D11 · Gastos con asiento (con y sin factura) y "copiar recurrentes del mes anterior"
        (`es_recurrente`, `id_gasto_origen`) · e2e: gasto General con factura (87/13) y
        Simplificado; copia de recurrentes; copiar dos veces no duplica · cerrada 2026-12-06
        (decisiones 210 a 212: la copia en dos pasos con el monto editable, una fecha para la copia,
        `claveEnvio` en compra y gasto con la migración `ClaveEnvioDocumentos`)
- [x] D12 · Libro diario del mes (orden `(fecha, numero)`), libro mayor por cuenta con filtro
        por producto, `cuadre.service` (spec §5.10; el stock valorado de un mes pasado sale del
        kardex) · e2e: tras compras, ventas, gastos y ajustes de prueba, las tres igualdades de
        §5.10 se cumplen · cerrada 2026-12-06 (decisiones 213 a 215: la tercera igualdad con G sin
        repartir, el mayor que reinicia las cuentas de resultados cada gestión, diario por mes y
        mayor por rango; también `GET /api/contabilidad/plan-cuentas` para V8)
- [x] D13 · Cierre y reapertura de mes: orden, cuadre obligatorio, crea `resultado_mensual` y
        `resultado_mensual_producto` (decisión 176), prorrateo (spec §5.4) con los porcentajes
        vigentes al cerrar, que guarda la bitácora del cierre (decisión 175), bloqueo exclusivo
        del periodo, bitácora (Opus) · unit del prorrateo (3 criterios, mes sin ventas); e2e:
        cierre OK, cierre rechazado sin el anterior cerrado, registro rechazado en mes cerrado,
        reapertura solo del último y borrado de la foto. Cierra en orden **todos** los meses desde
        `fecha_inicio`, también los vacíos (decisión 140), y rechaza `MANUAL_LINEA` si los
        porcentajes no suman 100 (decisión 143). De la revisión de D12:
        - `CuadreService.delMes` corre varias consultas. El cierre lo llama **después** de bloquear
          el periodo en exclusivo, así ningún documento del mes entra entre una consulta y otra.
        - La vista (`GET /cuadre`) y el mayor también corren varias consultas: van en una
          transacción `REPEATABLE READ` de solo lectura, para no mostrar un «no cuadra» pasajero
          si se registra un documento mientras se consulta.
        · cerrada 2026-12-06 (decisiones 216 a 219: solo meses terminados, la parte de una línea
        sin ventas queda sin asignar, el mes explícito, los meses se bloquean en orden ascendente)
- [x] D14 · Análisis: estado de resultados por producto y línea (cerrado y vista preliminar del
        mes en curso), ranking · e2e: Σ UN_i = resultado contable del mes; sin `ver_costos` no
        hay márgenes. De la revisión de D13:
        - La vista preliminar llama a `ResultadoMensualService.calcular` dentro de
          `enLecturaConsistente`, porque hace varias consultas.
        - En `faro-docs/db.drawio`, quitar «(propuesto)» de los títulos de los grupos ya
          implementados (con un subagente Sonnet).
        · cerrada 2026-12-07 (decisiones 220 a 223: vista preliminar de todo mes abierto,
        `MANUAL_LINEA` incompleto con aviso, sin `ver_costos` se omite lo que revela el costo,
        estado y lectura en una misma instantánea)
- [x] D15 · Dashboard (backend): evolución mensual de ventas, MC y utilidad, mes contra mes,
        marca del cambio de régimen · e2e con 3 meses cerrados. De la revisión de D14:
        - Todos los meses de la serie en **un** `enLecturaConsistente`: `EstadoResultadosService`
          expone el cálculo de un mes con el `manager` recibido (hoy `estadoEn` es privado y
          `consultar` abre su propia transacción).
        - `@OmitirSinVerCostos(MODULOS.DASHBOARD, …)` con `CAMPOS_DE_COSTO` más todo campo
          derivado (series de MC y utilidad, variaciones mes contra mes de MC o UN).
        - Cada mes de la serie con su `estado` (`CERRADO` o `PRELIMINAR`).
        · cerrada 2026-12-07 (decisiones 224 a 228: `hasta` y `meses`, meses abiertos como
        `PRELIMINAR`, marca del régimen desde el historial, variación del primer mes contra el
        anterior, % sobre el valor absoluto)
- [x] D16 · Admin de plataforma: listar negocios, activar y suspender, restablecer clave y
        desbloquear al dueño (con `UsuarioClaveService` de B7 y un actor `PLATAFORMA`; el evento
        va a la bitácora **del negocio del dueño**, no a la de plataforma), **restablecer la 2FA del dueño** (decisión 97: `totp_activo =
        false`, sin secreto ni códigos, `version_sesion + 1`, bitácora), **consulta de la
        bitácora de plataforma**, sin acceso a datos comerciales · e2e: el admin no entra a rutas
        de negocio; un negocio suspendido no entra; la bitácora de plataforma no expone datos
        comerciales; tras restablecer la 2FA el dueño entra con `OK` y sus sesiones previas dan 401.
        De la revisión de D15: «el admin no entra a rutas de negocio» incluye las de análisis
        (`estado-resultados`, `ranking`, `dashboard`), y ningún servicio de plataforma llama a
        `EstadoResultadosService.delMes` ni a `CuadreService.delMes` (reciben `idNegocio`).
        · cerrada 2026-12-07 (decisiones 229 a 236: módulo propio sin imports comerciales, el evento va a la
        bitácora del negocio con `registrarEnNegocio`, bitácora de plataforma con lista cerrada y autor de
        plataforma, clave temporal del sistema entregada una vez, motivo obligatorio al suspender y al
        restablecer la 2FA, lista solo con datos de cuenta, el admin reautentica con su código 2FA)
- [x] D17 · Seed de demostración (decisión 60): `npm run seed:demo`, 7 meses por los servicios
        reales con `RelojFijo`, cierre de cada mes, historias del mockup de A6, dueño sin 2FA,
        admin sin 2FA configurada, claves desde `.env.development` · `npm run seed:demo` sobre
        `faro_dev` vacío termina con 6 meses cerrados y el cuadre OK en todos; se niega si el
        negocio demo ya existe o fuera de `development`. De la revisión de D16:
        - `BitacoraService.registrarEnNegocio` falla cerrado también sin usuario en el contexto
          (hoy escribe con autor nulo); unit.
        - El admin queda sin 2FA y A1 pide su código para restablecer clave o 2FA del dueño: el
          guion (D18) enrola la 2FA del admin antes de mostrar esas acciones.
        · cerrada 2026-12-07 (decisiones 237 a 242: serie anclada al hoy real con `hoy` como parámetro, solo
        `DEMO_CLAVE` nueva, fallo a mitad deja lo escrito, venta y compra anuladas en el mes actual, historias
        comprobadas mes a mes por el e2e, `registrarEnNegocio` también sin usuario)
- [x] D18 · Guion de la defensa `docs/defensa.md` (solo documentación): recorrido de la demo
        (login con enrolamiento 2FA del admin, dashboard, la leche que pierde, POS en vivo,
        anulación, cierre con cuadre) para ensayarlo · recorrido ensayado completo sobre los
        datos de D17. De la revisión de D17:
        - El mes actual no se puede cerrar (no terminó, decisión 216): el cierre en vivo **reabre el
          último mes cerrado** (con motivo) y lo vuelve a cerrar, o muestra el cuadre y la foto de un
          mes cerrado.
        - La anulación en vivo usa otra venta del mes actual (la última de hoy ya está anulada).
        - Antes de ensayar: `DEMO_CLAVE` y `ADMIN_*` en `.env.development` y `npm run seed:demo`
          sobre `faro_dev` vacía; si el admin ya tenía 2FA, el guion no enrola en vivo.
        · cerrada 2026-12-08 (decisiones 243 a 248: ensayado por API sobre los datos de D17, con dos columnas
        «pantalla» y «por API»; el ensayo en pantalla queda en la tarea V13; `faro_dev` se reinicia antes de la
        defensa real)
- [x] V1 · (partida en V1a y V1b por la respuesta 1 de `docs/revisiones/V1.md`; se aplican una por vez, A2)
- [x] V1a · **Registro autoservicio** en `/registro` (público; formulario en pasos con nombre, NIT, valuación, régimen
        inicial, mes de inicio y cuenta; login automático al terminar) · flujo contra D2; el catálogo de regímenes pasa a
        público en el backend · hecha 2026-12-08 (decisiones 260 a 262), a la espera de su revisión
- [x] V1b · **Configuración del negocio**: datos (valuación y mes de inicio en solo lectura), régimen con historial y
        cambio, criterio de prorrateo con porcentajes por línea y categorías de gasto · flujo contra D1, D2 y D4.
        De la revisión de V1a: el correo que el registro pasa al login cuando falla el login automático va en el
        `state` de la navegación (`router.navigate([RUTAS.LOGIN], { state: { usuario } })`), no en `?usuario=` de la
        URL, para que no quede en el historial ni en los logs del servidor (OWASP: no poner datos personales en la URL);
        actualizar su spec y la decisión 261
        · hecha 2026-12-08 (decisiones 263 a 266), a la espera de su revisión
- [x] V2 · (partida en V2a y V2b por la respuesta 1 de `docs/revisiones/V2.md`; se aplican una por vez, A2)
- [x] V2a · **Líneas y productos**: `/lineas` y `/productos` (listas paginadas con búsqueda, filtro por línea, desactivados y reactivar;
        costo y valor solo con `ver_costos`) y el modelo común `Pagina<T>` · CRUD contra D4 · hecha 2026-12-08
        (decisiones 267 a 269), revisada y cerrada con V2
- [x] V2b · **Proveedores** (`/proveedores`) con el `PersonaSelectorComponent` compartido con usuarios (`permitirJuridica`: en usuarios
        solo Natural, en proveedores Natural o Jurídica; respuesta 2 y A1 de V2) · CRUD contra D4 · cerrada 2026-12-08 (decisiones 270 y 271; el nombre de una persona natural queda de solo lectura en la edición hasta que el backend devuelva los apellidos)
- [ ] (sin fecha) Backend · **proveedores: devolver `paterno` y `materno`** en `ProveedorDto` (hoy solo `nombre` completo) para que el nombre de una persona natural se pueda editar desde Proveedores sin perder los apellidos (pregunta nueva de V2b)
- [ ] (sin fecha) Backend · **usuarios: rechazar una persona `JURIDICA`** (400 al dar de alta con `idPersona` o `persona.tipo` jurídica) y
        **devolver `tipo` en `GET /api/personas`** para deshabilitar las empresas en el buscador de usuarios (A1 de V2: con V2b aparecen
        empresas proveedoras y hoy el backend las deja ser usuario)
- [x] V3a · Inventario: stock valorado con aviso de mínimo y kardex (solo lectura) · contra D8
- [x] V3b · Inventario: carga de inventario inicial (en tandas) y ajustes con anulación · contra D7
- [ ] (sin fecha) Backend · **ajustes de inventario: `claveEnvio`** (idempotencia, V3 A1; hoy el formulario solo deshabilita el botón y avisa si no hay respuesta)
- [x] V4 · Compras: registro y anulación · contra D9; manda siempre una `claveEnvio` (un UUID
        por formulario) y trata el 200 como guardada (decisión 212)
- [x] V5 · POS: buscar producto, carrito, cobro, comprobante imprimible (diseño del mockup de
        A6) · venta real contra D10 en menos de 4 interacciones por ítem. De la revisión de V4: la
        `claveEnvio` sale de una utilidad común `nuevaClaveEnvio()` en `shared/utils/` (UUID v4 con
        `crypto.getRandomValues`), usada por el POS y por compras en lugar de `crypto.randomUUID()`, que solo
        existe en contextos seguros (HTTPS o localhost) y rompería el formulario si la demo se abre desde
        el teléfono por la IP de la red local; con su spec (formato v4 y que dos llamadas difieren)
- [x] V6 · Ventas manuales resumidas y listado de ventas; anulación · contra D10; la resumida
        manda siempre una `claveEnvio` (un UUID por formulario) y trata el 200 como guardada
        (decisión 208)
- [x] V7 · Gastos y copia de recurrentes · contra D11; el alta manda siempre una `claveEnvio`
        (decisión 212); la copia lista los recurrentes, deja quitar y corregir montos, y una fecha
        (decisiones 210 y 211)
- [x] V8 · Contabilidad: plan de cuentas (lectura), diario, mayor con filtro por producto,
        vista del cuadre · contra D12
- [x] V9 · Cierre y reapertura de mes · contra D13; ajuste menor (revisión de V8): el kardex enlaza su documento solo si `puedeVer` su módulo (compras, ventas o ajustes), si no, texto, como el diario
- [x] V10 · Estado de resultados (cerrado y preliminar) y ranking · contra D14; enlaces «Ver estado de resultados» en Cierre mensual
- [x] V11 · Dashboard con chart.js (decisión 41), con la identidad del mockup · contra D15 con
        los datos de D17
- [x] V12 · Admin de plataforma: negocios, suspender, restablecer y desbloquear, **restablecer la
        2FA del dueño** (con confirmación), **consulta de la bitácora de plataforma** · contra D16
        · cerrada 2026-12-09 (decisiones 296 a 298; la bitácora de plataforma suma el nombre del negocio; la prueba en
        pantalla queda para V13)
- [x] V13 · Ensayo en pantalla del guion `docs/defensa.md` (decisión 243): recorrer los seis pasos sobre las
        pantallas F5 y V1 a V12 con un `faro_dev` recién sembrada, completar la columna «pantalla» y el registro
        (incluido el tiempo del recorrido en voz alta) · recorrido completo en pantalla sin recurrir a Swagger.
        De la revisión de D18: en `defensa.md` (paso 1b), «spec §3» → **spec §2**; el paso opcional «sin
        `ver_costos`» se muestra creando en vivo un rol con `estado_resultados.ver` sin `ver_costos` (el cajero
        no tiene análisis), o se quita del guion.
        · cerrada 2026-12-10 (decisiones 299 a 303; ensayo en pantalla y en voz alta, guion corto de 20 minutos y arreglos
        visuales de registro, producto, gráfico y paginador)
- [ ] (sin fecha) Frontend · **una sola confirmación al anular o reabrir**: `MotivoDialogComponent` pide el motivo y después
        «¿Está seguro?» (decisión 117: una confirmación por acción; visto en V13)
- [ ] (sin fecha) **Código 2FA errado**: el aviso dice «Credenciales inválidas» y queda fijo en pantalla aun después de entrar
        con el siguiente código; mensaje propio del código y cerrarlo al acertar (visto en V13)

**Orden sugerido**: B1, B2, B2b, B3–B8, A7 → B9 → F2–F6 (en paralelo con D1 cuando haya
contrato) → D1, D2, V1 → D3 → D4, V2 → D5 → D6 → D7, D8, V3 → D9, V4 → D10, V5, V6 → D11, V7
→ D12, V8 → D13, V9 → D14, V10 → D15, V11 → D16, V12 → D17 → D18.

**Renumeración del 2026-12-05** (D3, decisión 167). Las decisiones y las revisiones cerradas
conservan los ID de antes; esta tabla los traduce.

| Antes | Ahora | Tarea |
|---|---|---|
| D3 | D6 | Contabilidad (desglose, constructores, `AsientoService`); D3 pasó a ser el diseño del esquema |
| — | D5 | Esquema del núcleo (nueva) |
| D4 | D4 | Catálogo |
| D5 | D7 | Inventario núcleo |
| D6 | D8 | Inventario inicial y ajustes |
| D7 | D9 | Compras |
| D8 | D10 | Ventas |
| D9 | D11 | Gastos |
| D10 | D12 | Libros y cuadre |
| D11 | D13 | Cierre y reapertura |
| D12 | D14 | Análisis |
| D13 | D15 | Dashboard |
| D14 | D16 | Admin de plataforma |
| D15 | D17 | Seed de demostración |
| D16 | D18 | Guion de la defensa |

## Fase 3: Deseables de la preliminar (P+)
Una línea por grupo, en el orden de spec §6. Se desglosan en tareas (con su ID) al terminar la
Fase 2.

- Punto de equilibrio y alertas (spec §5.6)
- Recomendaciones por reglas (spec §5.6)
- Proyección de ventas (spec §5.7)
- Balance de comprobación
- Sucursales: UI, inventario por sucursal y traspasos; `usuario.id_sucursal` (decisión 145)
- Planes y pago por QR
- Exportación de reportes a Excel/PDF
- Historial de avisos: campana con los errores no vistos y panel de avisos (decisión 118, SPEC-44 D4 de SIAP-Dev)
