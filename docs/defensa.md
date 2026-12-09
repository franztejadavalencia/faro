# Guion de la defensa de FARO

Guion del recorrido de la demostración (D18; decisiones 243 a 248). **Sin secretos**: este archivo se
commitea y solo nombra variables (`DEMO_CLAVE`, `ADMIN_CLAVE`); nunca una clave, un secreto TOTP, una `uri`
`otpauth://`, un QR, un código de respaldo ni un token.

**Cómo leerlo.** Cada paso tiene el *resultado esperado* y el *plan B*. Las dos columnas de «Dónde» son:
**Pantalla** (la que lo mostrará y la tarea que la entrega; `pendiente` = aún no existe) y **Por API** (lo que
se ensayó, con Swagger en `/api/docs` o un cliente HTTP). Hasta que existan las pantallas, el recorrido real es
por API; la tarea «ensayo en pantalla del guion» (después de V12) lo repite sobre las pantallas.

**Cifras.** El seed se ancla al día real en que se corre (decisión 237): los montos cambian de un día a otro.
El guion fija **relaciones y signos** y dice dónde mirar; los montos del ensayo van solo en la sección 4.

## 0. Antes de empezar

1. En `faro-backend/.env.development` (lo edita la persona, no Claude Code): `DEMO_CLAVE` (8 a 72 bytes),
   `ADMIN_USUARIO`, `ADMIN_CLAVE`, `ADMIN_NOMBRE`. El backend de FARO va en otro puerto si SIAP-Dev ocupa el 3000:
   `PORT=3001` y `CORS_ORIGIN=http://localhost:4201` (variables de entorno del proceso; no se cambia el archivo).
2. `faro_dev` **vacía y migrada** (`npm run migration:run`), y entonces `npm run seed:demo` (~1 min). Debe terminar
   con 6 meses `CERRADO`, el actual `PRELIMINAR` y la línea de usuarios: dueño `demo`, `cajero` y el admin.
   **Mira la salida del admin**: «creado, sin 2FA configurada» → el paso 1 se hace en vivo. Si dice que **ya existía**,
   el seed no lo toca: con 2FA ya enrolada el paso 1 no se puede mostrar en vivo (se explica y se pasa al 2).
3. Backend: `npm run start:dev` (en el puerto elegido). Comprobación: `GET /api/salud` → `estado: ok`.
4. Usuarios: **`demo`** (dueño) y **`cajero`** (rol Empleado) con `DEMO_CLAVE`; el admin con `ADMIN_USUARIO` y
   `ADMIN_CLAVE`. Ninguno de los dos primeros tiene 2FA.
5. Para la 2FA del admin: la app autenticadora en el teléfono, **o** el plan B del paso 1 (generador de escritorio).
6. **Reiniciar (antes de cada ensayo y obligatorio antes de la defensa real).** Los pasos en vivo dejan huella (la 2FA
   del admin, una venta, una anulación, una reapertura y un cierre más) y `seed:demo` se niega si el negocio ya
   existe. Se borra y se vuelve a crear `faro_dev`, `npm run migration:run` y `npm run seed:demo` (decisión 239).
   **La base de la defensa nunca es la del ensayo**: el admin del ensayo quedó enrolado con un secreto que pasó por un
   script; en la defensa se enrola de nuevo con el teléfono.

## 1. Mapa del recorrido

| # | Rol | Qué se muestra | Resultado esperado | Pantalla | Por API |
|---|---|---|---|---|---|
| 1 | Admin | Login → configurar la 2FA → entrar con código | El login pide `CONFIGURAR_2FA`; tras el primer código, sesión y códigos de respaldo (una sola vez); el siguiente login pide `VERIFICAR_2FA` | F4 y F5 (login y 2FA; la prueba en pantalla es V13) | `POST /auth/login`, `/auth/2fa/configurar`, `/auth/2fa/verificar` |
| 1b | Admin | Negocios, suspender y activar, bitácora de plataforma | Lista con «Tienda Demo»; suspendido, el dueño **no entra**; activo, entra; la bitácora de plataforma muestra los eventos sin datos comerciales | **V12 pendiente** | `GET /plataforma/negocios`, `POST …/{id}/suspender`, `…/activar`, `GET /plataforma/bitacora` |
| 2 | Dueño | Dashboard | 7 meses: 6 `CERRADO` y el actual `PRELIMINAR`; la **marca del cambio a General** en el mes 4 (septiembre del ensayo) y la caída de la venta neta con los mismos precios | **V11 hecha** (Dashboard, o «Ver el dashboard» desde el Inicio) | `GET /analisis/dashboard?meses=7` |
| 3 | Dueño | La leche que pierde | En cada mes cerrado: leche con MC > 0 y UN < 0; azúcar con MC < 0; aceite y leche bajo el mínimo; detergente con stock y sin ventas | **V10 hecha** (Análisis → Estado de resultados y Ranking) | `GET /analisis/estado-resultados?mes=`, `/analisis/ranking?mes=`, `GET /inventario/stock` |
| 4 | Cajero | POS en vivo | Una venta de 2 ítems (fecha de hoy): comprobante, stock que baja, asiento en el diario | V5 (POS y comprobante) | `POST /pos/ventas`, `GET /inventario/stock`, `GET /contabilidad/diario` |
| 5 | Dueño | Anulación en vivo | Otra venta de hoy anulada con motivo: stock repuesto, asiento de reversión, `ANULACION_DOCUMENTO` en la bitácora | V6 (ventas y anulación) | `POST /ventas/{id}/anular`, `GET /bitacora` |
| 6 | Dueño | Cierre con cuadre | Cerrar el mes actual: 400; reabrir un mes que no es el último: 400; reabrir el último con motivo y volver a cerrar: mismas cifras y cuadre en `cuadra: true` | V8 y V9 | `POST /cierre/cerrar`, `/cierre/reabrir`, `GET /cierre`, `GET /contabilidad/cuadre` |

## 2. Los pasos

### Paso 1 · Admin de plataforma: enrolar la 2FA y entrar
*Datos de partida:* el admin sin 2FA (sección 0.2).
1. **Login** con `ADMIN_USUARIO` y `ADMIN_CLAVE`. Esperado: `estado: CONFIGURAR_2FA` y un token temporal (5 min).
2. **Configurar**: se muestra el QR; la app lo escanea. Para escribirlo a mano está el secreto en grupos de 4.
3. **Verificar** con el primer código de 6 dígitos. Esperado: `estado: OK` y los **códigos de respaldo, una sola vez**
   (se anotan aparte; no se vuelven a ver).
4. **Cerrar sesión y volver a entrar**: el login pide `VERIFICAR_2FA` y acepta el código **del siguiente paso de 30 s**
   (un código no se reutiliza). Si aún no cambió, esperar el siguiente.
- *Plan B:* si el teléfono falla, el secreto en grupos de 4 en un generador TOTP de escritorio; si falla también, un
  **código de respaldo** en su lugar (cada uno sirve una vez). El código antirreúso explica el «código incorrecto o ya usado».
- *Se menciona sin ejecutar:* el admin también puede restablecer la clave o la 2FA del dueño, pidiendo su código y un
  motivo (A1 de D16). No se hace en vivo: cambiaría `DEMO_CLAVE` y la cuenta del dueño (decisión 245).

### Paso 1b · Plataforma: negocios, suspender, activar, bitácora
1. **Lista de negocios**: «Tienda Demo», `ACTIVO`, régimen General, dos usuarios activos, dueño `demo` sin 2FA.
2. **Suspender** con motivo (obligatorio). Esperado: estado `SUSPENDIDO`.
3. **El dueño intenta entrar** (otra ventana): responde **401 «Credenciales inválidas»**, el mismo mensaje que con una
   clave mala (no revela que el negocio está suspendido).
4. **Activar** (motivo opcional): `ACTIVO`; el dueño entra (`estado: OK`).
5. **Bitácora de plataforma**: aparecen `NEGOCIO_SUSPENDIDO` y `NEGOCIO_ACTIVADO` (y los eventos de la 2FA del admin);
   **sin ninguna venta, compra ni monto** (el admin no ve datos comerciales, spec §3).

### Paso 2 · Dueño: el dashboard
*Login:* `demo` con `DEMO_CLAVE` (entra directo).
1. Serie de 7 meses: seis `CERRADO` y el actual `PRELIMINAR`, con la variación contra el mes anterior.
2. **El cambio de régimen**: en el mes 4 de la serie la marca `cambioDeRegimen` y la venta neta baja (en el ensayo,
   −19,69 %) **sin cambiar un precio**: con el General la venta neta es el 84 % de lo cobrado (spec §5.1). A partir de ahí
   el resultado del negocio queda cerca de cero.
- **Cuidado con el mes actual**: su `PRELIMINAR` asigna **todo** el gasto del mes contra solo los días que lleva
  vendiendo, así que su resultado sale muy negativo (en el ensayo −2.739,60 con 8 días de ventas). No es una pérdida:
  se dice «mes en curso, el gasto ya está completo y las ventas no». El análisis de rentabilidad se cuenta con los meses cerrados.

### Paso 3 · La leche que pierde
*Mes de referencia:* el último cerrado (noviembre en el ensayo) y uno del Simplificado (agosto).
1. **Estado de resultados del mes**: la **leche** vende más que nadie en valor (588 u. en agosto) y deja **margen de
   contribución positivo y utilidad neta negativa**: gana al vender y pierde al cargarle su parte del gasto del negocio.
2. **Ranking**: «pierde» = leche y azúcar; «gana» = agua, pan y refresco.
3. **El azúcar** se vende bajo el costo: MC negativo en **todos** los meses.
4. **Stock valorado**: aceite y leche **bajo el stock mínimo**; el detergente industrial con 30 unidades, el mayor valor
   inmovilizado y **sin una sola venta** (producto sin rotación).
5. *Opcional:* el `cajero` no entra al análisis ni al dashboard (403 «No tiene permiso para esta operación»); lo que
   oculta los costos a un rol que sí entra (decisión 222) no se ve con los roles de la demo.
- *Qué decir:* el análisis de rentabilidad sale de la contabilidad y **cuadra** con ella (paso 6).

### Paso 4 · POS en vivo
*Con el reloj real: la venta lleva la fecha de hoy.*
1. Entrar como **`cajero`**. Vender 2 refrescos y 10 panes en efectivo (el POS no pide precio ni fecha).
2. Esperado: comprobante con total (en el ensayo 40,00), el **stock baja** exactamente lo vendido, y en el diario una
   línea nueva `Venta N° <n>`. El diario va en orden de fecha ascendente: la venta está en la **última página**.
3. El estado de resultados del mes actual se mueve (la venta neta sube; sigue `PRELIMINAR`).
- *Plan B:* si el stock del producto elegido no alcanza, elegir otro (el POS responde 400 sin tocar nada).
- Un reenvío con la misma `claveEnvio` devuelve lo guardado (no duplica); se menciona.

### Paso 5 · Anulación en vivo
1. **Elegir una venta de hoy que no sea la última**: el seed ya anuló la última (`#573` en el ensayo, «Cobro duplicado
   en caja»), y la del paso 4 se deja. Listado de ventas **de hoy** (sin `desde` el listado es el del día).
2. **Anular con motivo** (dueño). Esperado: `anulado: true` con el motivo y quién la anuló; el stock vuelve (en el
   ensayo +5 de yogurt); en el diario un asiento `REVERSION`; en la bitácora `ANULACION_DOCUMENTO`.
- Una venta de un mes **cerrado** no se anula (mes cerrado → 400): se menciona.

### Paso 6 · Cierre con cuadre
*El mes actual no se puede cerrar (no terminó, decisión 216):* se reabre y se vuelve a cerrar el **último mes cerrado**.
1. **Cerrar el mes actual** → 400 «El mes MM/AAAA todavía no terminó».
2. **Reabrir un mes anterior al último** → 400 «Solo se reabre el último mes cerrado: reabra primero MM/AAAA».
3. **Reabrir el último cerrado** con motivo → queda `ABIERTO`, **sin foto**: su estado de resultados pasa a `PRELIMINAR`
   (con las mismas cifras). El listado de cierre lo marca `cerrable`.
4. **Cerrar de nuevo**: el cierre **comprueba el cuadre** y responde el resumen (criterio, gasto total, gasto sin asignar,
   venta neta, MC y UN). Esperado: **las mismas cifras de antes** (el cierre recalcula desde documentos que no cambiaron).
5. **Cuadre del mes**: `cuadra: true` en las tres igualdades: inventario (auxiliares = cuenta = kardex), ventas
   (auxiliares = cuenta) y resultado (utilidad por producto = resultado contable).
6. **Bitácora**: `REAPERTURA_MES` y `CIERRE_MES`, con quién y cuándo.
- Si algo no cuadra, el cierre se niega con 400 y las igualdades que fallan (ya probado en D13).

## 3. Preguntas probables y plan B

| Si… | Entonces |
|---|---|
| El teléfono no genera el código | Plan B del paso 1: secreto en grupos de 4 o un código de respaldo |
| «Código incorrecto o ya usado» | Esperar el siguiente paso de 30 s; no reusar el del enrolamiento |
| Cuentas bloqueadas por intentos | El admin las desbloquea (`…/dueno/desbloquear`); el bloqueo es temporal |
| El backend no responde | `GET /api/salud`; revisar el puerto y `CORS_ORIGIN` |
| `seed:demo` «ya existe» | Se reinicia la base (0.6); no hay `--reset` (decisión 239) |
| Un mes aparece como `PRELIMINAR` con pérdida enorme | Es el mes en curso (Paso 2); se explica |
| «¿Por qué no se cierra diciembre?» | Decisión 216: solo se cierran meses terminados; cerrarlo bloquearía el POS de hoy |
| «¿Cómo sé que el análisis es correcto?» | El cuadre del paso 6: tres igualdades entre auxiliares, cuentas y kardex |
| Hoy es día 1 o 2 del mes | El mes actual tiene pocas ventas y sin el gasto del día 5; el recorrido no cambia |

## 4. Registro del ensayo

**Ensayo 1 · 2026-12-08 · Claude Code, por API** sobre `faro_dev` recién sembrada (`npm run seed:demo`), backend en
`PORT=3001`. Un script en el scratchpad (fuera del repo) calculó los códigos TOTP y no guardó el secreto ni lo imprimió.

| Paso | Resultado | Lo visto |
|---|---|---|
| Seed | OK | Negocio «Tienda Demo» desde 2026-06-01; 573 ventas, 27 compras, 21 gastos, 22 ajustes; admin creado sin 2FA |
| 1 | OK | `CONFIGURAR_2FA` → verificar `OK` con respaldo (una vez) → login siguiente `VERIFICAR_2FA` → `OK` |
| 1b | OK | 1 negocio activo (General, 2 usuarios); suspendido → dueño 401 «Credenciales inválidas»; activado → `OK`; bitácora de plataforma con `NEGOCIO_SUSPENDIDO`, `NEGOCIO_ACTIVADO` y eventos de 2FA |
| 2 | OK | Serie 2026-06 a 2026-12; `cambioDeRegimen` solo en 2026-09; variación de la VN de septiembre −19,69 % |
| 3 | OK | Ver tabla de cifras; aceite (13 de 25) y leche (44 de 60) bajo el mínimo; detergente 30 u. (valor 1.350,00) sin ventas |
| 4 | OK | POS del cajero: venta #574, total 40,00; Pan 270 → 260, Refresco 44 → 42; asiento 647 |
| 5 | OK | Anulada #572 (total 134,81); yogurt 15 → 20; asiento 648 `REVERSION`; `ANULACION_DOCUMENTO` |
| 6 | OK | Cerrar dic: 400; reabrir oct: 400; reabrir nov: `ABIERTO`; cerrar nov: `CERRADO`; **cifras idénticas antes y después**; cuadre `cuadra: true` en inventario, ventas y resultado |

**Cifras del ensayo** (venta neta · MC · resultado del negocio; gasto del mes entre paréntesis)

| Mes | Estado | Régimen | VN | MC | Resultado | Gasto |
|---|---|---|---|---|---|---|
| 2026-06 | CERRADO | Simplificado | 16.846,10 | 5.993,18 | 2.393,18 | 3.600,00 |
| 2026-07 | CERRADO | Simplificado | 18.043,80 | 6.415,52 | 2.852,52 | 3.563,00 |
| 2026-08 | CERRADO | Simplificado | 18.076,80 | 6.468,03 | 2.854,03 | 3.614,00 |
| 2026-09 | CERRADO | General (cambio) | 14.516,82 | 3.373,65 | −202,35 | 3.576,00 |
| 2026-10 | CERRADO | General | 14.934,44 | 3.603,26 | 7,26 | 3.596,00 |
| 2026-11 | CERRADO | General | 14.313,51 | 3.422,86 | −215,14 | 3.638,00 |
| 2026-12 | PRELIMINAR | General | 4.111,74 | 889,40 | −2.739,60 | 3.629,00 |

Leche · azúcar por mes (MC / UN): agosto leche **799,20 / −70,71**, azúcar −225,00 / −494,90; noviembre leche
**92,24 / −757,75**, azúcar −405,72 / −670,89. Ranking de noviembre: gana agua (298,21), pan (286,61) y refresco
(191,62); pierde leche (−757,75) y azúcar (−670,89). Cuadre de noviembre: inventario 5.803,49 en los tres lados; ventas
14.824,80; resultado −215,14 = −215,14. Foto de noviembre idéntica antes y después de reabrir y volver a cerrar.

**Observaciones del ensayo (a mirar en el ensayo en pantalla)**
- La leche en noviembre deja un MC de solo 92,24: la historia se cumple por poco; si cambia el catálogo, cuidar este margen.
- El `cajero` recibe 403 en el análisis y el dashboard (no tiene esos módulos): el paso opcional del paso 3 se ajustó.
- El listado de ventas, sin `desde`, es el del día (3 ventas POS por día en el seed); con `desde=AAAA-MM-01` es el del mes.
- El diario va en orden ascendente; la venta nueva y su reversión están en la última página.
- Las pantallas de POS (V5), análisis (V10, V11), cierre y cuadre (V8, V9), admin (V12) y ventas (V6)
  no existen aún: **este registro es solo por API**. No se midió el tiempo de la presentación en voz alta.

**Pendiente de este registro:** el ensayo en pantalla (tarea después de V12) y medir el tiempo del recorrido.
