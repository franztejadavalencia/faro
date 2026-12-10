# Guion de la defensa de FARO

Guion del recorrido de la demostración (D18 y V13; decisiones 243 a 248 y 299 a 302). **Sin secretos**: este archivo
se commitea y solo nombra variables (`DEMO_CLAVE`, `ADMIN_CLAVE`); nunca una clave, un secreto TOTP, una `uri`
`otpauth://`, un QR, un código de respaldo ni un token.

**Cómo leerlo.** Cada paso tiene el *resultado esperado* y el *plan B*. La defensa se hace **en pantalla**; la columna
«Por API» del mapa queda como respaldo (ensayo 1, por Swagger en `/api/docs` o un cliente HTTP).

**Cifras.** El seed se ancla al día real en que se corre (decisión 237): los montos cambian de un día a otro.
El guion fija **relaciones y signos** y dice dónde mirar; los montos del ensayo van solo en la sección 4.

## 0. Antes de empezar

1. En `faro-backend/.env.development` (lo edita la persona, no Claude Code): `DEMO_CLAVE` (8 a 72 bytes),
   `ADMIN_USUARIO`, `ADMIN_CLAVE`, `ADMIN_NOMBRE`.
2. **SIAP-Dev apagado**: FARO usa sus puertos normales, 3000 (API) y 4200 (pantallas), sin cambiar configuración.
3. `faro_dev` **vacía y migrada**, y entonces el seed (~1 min), **el mismo día de la presentación**: se ancla al día en que
   se corre y, sembrada la víspera, «Hoy» en Ventas solo muestra lo vendido en vivo. Debe terminar con 6 meses `CERRADO`, el actual
   `PRELIMINAR` y la línea de usuarios: dueño `demo`, `cajero` y el admin. **Mira la salida del admin**: «creado, sin 2FA
   configurada» → el paso 1 se hace en vivo. Si dice que **ya existía**, el seed no lo toca: con 2FA ya enrolada el paso 1
   no se puede mostrar en vivo (se explica y se pasa al 2).
4. Dos terminales: en `faro-backend`, `npm.cmd run start:dev` (`GET http://localhost:3000/api/salud` → `estado: ok`); en
   `faro-frontend`, `npm.cmd start` (`http://localhost:4200`).
5. Usuarios: **`demo`** (dueño) y **`cajero`** (rol Empleado) con `DEMO_CLAVE`; el admin con `ADMIN_USUARIO` y
   `ADMIN_CLAVE`. Ninguno de los dos primeros tiene 2FA.
6. **Dos ventanas del navegador, una normal y una privada.** La sesión es de todo el navegador (decisión 47): con una
   abierta, `/login` lleva al Inicio. En la **normal** van el admin y después el dueño; en la **privada**, el intento del
   dueño suspendido y el cajero.
7. Para la 2FA del admin: la app autenticadora en el teléfono, **o** el plan B del paso 1 (generador de escritorio).
8. **Reiniciar (antes de cada ensayo y obligatorio antes de la defensa real).** Los pasos en vivo dejan huella (la 2FA
   del admin, una venta, una anulación, una reapertura y un cierre más) y `seed:demo` se niega si el negocio ya
   existe (decisión 239). Con el backend detenido, en PowerShell y desde `faro-backend` (pide la clave de `postgres`):

   ```powershell
   & "C:\Program Files\PostgreSQL\16\bin\dropdb.exe" -h localhost -U postgres faro_dev
   & "C:\Program Files\PostgreSQL\16\bin\createdb.exe" -h localhost -U postgres faro_dev
   npm.cmd run migration:run
   npm.cmd run seed:demo
   ```

   **La base de la defensa nunca es la del ensayo**: en la defensa el admin se enrola de nuevo con el teléfono. Si el
   navegador conserva una sesión de antes, se cierra al primer pedido.

## Guion corto (20 minutos, decisión 303)

**Es el que se presenta.** Lo que sigue (mapa y pasos 1 a 6) queda para las preguntas. Antes de empezar: sección 0, con la
base sembrada el mismo día; una ventana normal y una privada.

### A. Un negocio desde cero (≈7 min)
Idea: «con un solo producto y una venta ya se ve cuánto se gana».

1. `/registro`: nombre del negocio, **PPP** y **Régimen Simplificado**; mes de inicio el actual; la cuenta del dueño (un
   correo de ejemplo y una contraseña anotada antes). Entra solo.
2. **Catálogo → Líneas**: una línea («Bebidas»). **Catálogo → Productos**: «Agua 600 ml», unidad, **precio 10**.
3. **Inventario → Compras**: 10 unidades por **Bs 60** en total (cada una costó 6).
4. **Punto de venta**: vender **1**.
5. **Análisis → Estado de resultados**, «Por producto»: venta Bs 10, costo Bs 6, **gana Bs 4**.
6. **Gastos → Nuevo gasto**: categoría «Alquileres», «Alquiler del puesto», **Bs 10**. Volver al estado de resultados: el producto **pierde Bs 6**.
   - *Qué decir:* «cada unidad deja Bs 4; para cubrir Bs 10 de gasto hay que vender **3**». Es el punto de equilibrio,
     calculado a mano: FARO todavía no lo calcula.

### B. Un negocio con historia: «Tienda Demo» (≈8 min)
1. Ventana privada, **cajero**: una venta de 2 refrescos y 10 panes. Es el trabajo del día: no pide precio ni fecha.
2. Ventana normal, **dueño** `demo`: **Dashboard**. Seis meses cerrados y el actual preliminar (su pérdida es porque el
   gasto del mes está completo y las ventas no). La marca de septiembre: cambió el régimen y bajó lo que queda de cada
   venta, sin tocar precios.
3. **Análisis → Ranking**, noviembre: ganan agua y pan; pierden **leche** y **azúcar**.
4. **Estado de resultados**, noviembre, «Por producto»: la leche deja margen pero **no cubre su parte del gasto**; el azúcar
   se vende **bajo el costo**.
   - *Punto de equilibrio de noviembre:* gasto 3.638,00 ÷ margen 23,91 % ≈ **Bs 15.213** de venta neta. Se vendieron
     14.313,51: por eso el resultado es **−215,14**.
5. **Inventario → Stock y kardex**: lo que está **bajo el mínimo** y el detergente, con dinero parado.

### C. Preguntas (≈5 min)
Cierre y cuadre (paso 6), anulación (paso 5), costos ocultos al cajero (paso 3), admin y 2FA (pasos 1 y 1b). Alertas
automáticas, punto de equilibrio calculado y proyección son la fase siguiente (spec §5.6 y §5.7).

## 1. Mapa del recorrido

| # | Rol | Qué se muestra | Resultado esperado | Pantalla | Por API |
|---|---|---|---|---|---|
| 1 | Admin | Login → configurar la 2FA → entrar con código | El login pide `CONFIGURAR_2FA`; tras el primer código, sesión y códigos de respaldo (una sola vez); el siguiente login pide `VERIFICAR_2FA` | `/login` (configurar y verificar la 2FA) | `POST /auth/login`, `/auth/2fa/configurar`, `/auth/2fa/verificar` |
| 1b | Admin | Negocios, suspender y activar, bitácora de plataforma | Lista con «Tienda Demo»; suspendido, el dueño **no entra**; activo, entra; la bitácora de plataforma muestra los eventos sin datos comerciales | Plataforma → Negocios (`/plataforma/negocios`) y Bitácora de plataforma (`/plataforma/bitacora`) | `GET /plataforma/negocios`, `POST …/{id}/suspender`, `…/activar`, `GET /plataforma/bitacora` |
| 2 | Dueño | Dashboard | 7 meses: 6 `CERRADO` y el actual `PRELIMINAR`; la **marca del cambio a General** en el mes 4 (septiembre del ensayo) y la caída de la venta neta con los mismos precios | Análisis → Dashboard (`/dashboard`) | `GET /analisis/dashboard?meses=7` |
| 3 | Dueño | La leche que pierde | En cada mes cerrado: leche con MC > 0 y UN < 0; azúcar con MC < 0; aceite y leche bajo el mínimo; detergente con stock y sin ventas | Análisis → Estado de resultados y Ranking; Inventario → Stock y kardex (`/inventario`) | `GET /analisis/estado-resultados?mes=`, `/analisis/ranking?mes=`, `GET /inventario/stock` |
| 4 | Cajero | POS en vivo | Una venta de 2 ítems (fecha de hoy): comprobante, stock que baja, asiento en el diario | Ventas → Punto de venta (`/pos`); como dueño, Stock y Contabilidad → Libro diario | `POST /pos/ventas`, `GET /inventario/stock`, `GET /contabilidad/diario` |
| 5 | Dueño | Anulación en vivo | Otra venta de hoy anulada con motivo: stock repuesto, asiento de reversión, `ANULACION_DOCUMENTO` en la bitácora | Ventas → Ventas (`/ventas`); Seguridad → Bitácora | `POST /ventas/{id}/anular`, `GET /bitacora` |
| 6 | Dueño | Cierre con cuadre | El mes actual no ofrece «Cerrar» y solo el último cerrado ofrece «Reabrir»; reabrirlo con motivo y volver a cerrarlo: mismas cifras y el mes cuadra | Cierre mensual (`/cierre`) y Contabilidad → Cuadre contable (`/contabilidad/cuadre`) | `POST /cierre/cerrar`, `/cierre/reabrir`, `GET /cierre`, `GET /contabilidad/cuadre` |

## 2. Los pasos

### Paso 1 · Admin de plataforma: enrolar la 2FA y entrar
*Datos de partida:* el admin sin 2FA (sección 0.2).
1. **Login** con `ADMIN_USUARIO` y `ADMIN_CLAVE`. Esperado: `estado: CONFIGURAR_2FA` y un token temporal (5 min).
2. **Configurar**: se muestra el QR; la app lo escanea. Para escribirlo a mano está el secreto en grupos de 4.
3. **Verificar** con el primer código de 6 dígitos. Esperado: `estado: OK` y los **códigos de respaldo, una sola vez**
   (se anotan aparte; no se vuelven a ver).
4. **Cerrar sesión y volver a entrar**: el login pide `VERIFICAR_2FA` y acepta el código **del siguiente paso de 30 s**
   (un código no se reutiliza). Si aún no cambió, esperar el siguiente.
- Si un código falla, aparece un aviso rojo («Credenciales inválidas») que **no se cierra solo**: cerrarlo con la X antes
  de seguir, o queda en pantalla al entrar.
- *Plan B:* si el teléfono falla, el secreto en grupos de 4 en un generador TOTP de escritorio; si falla también, un
  **código de respaldo** en su lugar (cada uno sirve una vez). El código antirreúso explica el «código incorrecto o ya usado».
- *Se menciona sin ejecutar:* el admin también puede restablecer la clave o la 2FA del dueño, pidiendo su código y un
  motivo (A1 de D16). No se hace en vivo: cambiaría `DEMO_CLAVE` y la cuenta del dueño (decisión 245).

### Paso 1b · Plataforma: negocios, suspender, activar, bitácora
1. **Negocios**: «Tienda Demo», Activo, régimen General, dos usuarios activos, dueño `demo` sin marca de 2FA.
2. **Suspender** (ícono de la fila) con motivo, obligatorio. Esperado: la fila pasa a «Suspendido».
3. **El dueño intenta entrar** en la **ventana privada**: «Credenciales inválidas», el mismo mensaje que con una clave
   mala (no revela que el negocio está suspendido).
4. **Activar** (motivo opcional): «Activo»; el dueño entra en la ventana privada. Cerrar esa sesión.
5. **Bitácora de plataforma** (o «Ver en la bitácora» en la fila, que filtra por el negocio): «Negocio suspendido» y
   «Negocio activado» con el nombre del negocio; sin el filtro, también el acceso del admin. **Ninguna venta, compra ni
   monto** (el admin no ve datos comerciales, spec §2).

### Paso 2 · Dueño: el dashboard
*Login:* en la ventana normal, cerrar la sesión del admin y entrar como `demo` con `DEMO_CLAVE` (entra directo).
1. Serie de 7 meses: seis cerrados y el actual preliminar, con la comparación contra el mes anterior.
2. **El cambio de régimen**: la marca está en el mes 4 de la serie. Eligiendo ese mes en «Hasta el mes», la
   comparación muestra que la venta neta baja (en el ensayo,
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
5. **Costos según el rol**: en la ventana privada, entrar como `cajero` y abrir **Stock y kardex**: ve cantidades y
   mínimos, **sin costo promedio, valor ni valor del inventario**; en la del dueño sí están. Tampoco tiene análisis ni
   dashboard en el menú.
- *Qué decir:* el análisis de rentabilidad sale de la contabilidad y **cuadra** con ella (paso 6).

### Paso 4 · POS en vivo
*Con el reloj real: la venta lleva la fecha de hoy.*
1. En la ventana privada, como **`cajero`**: **Punto de venta**, vender 2 refrescos y 10 panes en efectivo (el POS no
   pide precio ni fecha).
2. Esperado: comprobante con total (en el ensayo 40,00). En la ventana del **dueño** (el cajero no tiene contabilidad):
   el **stock baja** exactamente lo vendido y al final del **Libro diario** del mes está `Venta N° <n>`
   (con más de una página, antes «Ir a lo más reciente»).
3. El estado de resultados del mes actual se mueve (la venta neta sube; sigue preliminar).
- *Plan B:* si el stock del producto elegido no alcanza, elegir otro (el POS responde 400 sin tocar nada).
- Un reenvío con la misma `claveEnvio` devuelve lo guardado (no duplica); se menciona.

### Paso 5 · Anulación en vivo
1. Como **dueño**, **Ventas** → «Este mes» con «Ver también las anuladas» y «Consultar». **Elegir una venta que no esté anulada ni sea la del paso 4**: el seed ya anuló la
   última de su serie («Cobro duplicado en caja»).
2. **Anular con motivo** («Anular» y luego «Aceptar» en la confirmación). Esperado: «Anulada», con el motivo y quién la anuló; el stock vuelve; en el Libro diario aparece
   la reversión y en **Bitácora**, «Anulación de documento».
- Una venta de un mes **cerrado** no se anula: se menciona.

### Paso 6 · Cierre con cuadre
*El mes actual no se puede cerrar (no terminó, decisión 216):* se reabre y se vuelve a cerrar el **último mes cerrado**.
1. **Cierre mensual**: el mes actual no tiene botón «Cerrar» y dice «Todavía no terminó»; entre los cerrados, solo el
   último ofrece «Reabrir». Se explica la regla (decisiones 216 y 217): no hace falta provocar un error.
2. Antes de reabrir, abrir el **Estado de resultados** del último mes cerrado y mirar las cifras.
3. **Reabrir** ese mes con motivo («Reabrir» y luego «Aceptar») → queda abierto, **sin foto**: su estado de resultados pasa a preliminar con las mismas
   cifras.
4. **Cerrar** de nuevo: el cierre comprueba el cuadre y muestra el **resumen del cierre** (criterio, gasto total, gasto sin
   asignar, venta neta, margen y utilidad). Esperado: **las mismas cifras de antes** (recalcula desde documentos que no
   cambiaron).
5. **Cuadre contable** del mes: cuadran las tres igualdades: inventario (auxiliares = cuenta = kardex), ventas
   (auxiliares = cuenta) y resultado (utilidad por producto = resultado contable).
6. **Bitácora**: «Reapertura de mes» y «Cierre de mes», con quién y cuándo.
- Si algo no cuadra, el cierre se niega y muestra las igualdades que fallan, con el enlace al cuadre.

## 3. Preguntas probables y plan B

| Si… | Entonces |
|---|---|
| El teléfono no genera el código | Plan B del paso 1: secreto en grupos de 4 o un código de respaldo |
| «Código incorrecto o ya usado» | Esperar el siguiente paso de 30 s; no reusar el del enrolamiento |
| Cuentas bloqueadas por intentos | El admin desbloquea al dueño desde Negocios; el bloqueo es temporal |
| El backend no responde | `GET http://localhost:3000/api/salud`; revisar que SIAP-Dev no ocupe el 3000 ni el 4200 |
| `seed:demo` «ya existe» | Se reinicia la base (0.8); no hay `--reset` (decisión 239) |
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

**Ensayo 2 · 2026-12-10 · en pantalla** (primera pasada, decisión 299): Claude Code manejó Chrome y la persona escribió las
claves y los códigos. `faro_dev` sembrada el 2026-12-09; FARO en 3000 y 4200. Sin Swagger.

| Paso | Resultado | Lo visto |
|---|---|---|
| 1 | OK | Configurar la 2FA (el primer código falló y el segundo activó), códigos de respaldo y, al volver a entrar, solo el código |
| 1b | OK | «Tienda Demo» activa, General, 2 usuarios; suspendida, `demo` recibe «Credenciales inválidas»; activada, entra; la bitácora de plataforma muestra los dos eventos con el nombre y sin montos |
| 2 | OK | 6 cerrados y diciembre preliminar; marca en septiembre; con «hasta» septiembre, venta neta −19,69 % |
| 3 | OK | Noviembre: leche MC +92,24 y UN −757,75; azúcar −405,72 y −670,89; ganan agua y pan. Aceite y leche bajo el mínimo. El cajero ve el stock sin costos ni valor |
| 4 | OK | Venta 577 del cajero por 40,00; refresco 37 → 35 y pan 234 → 224; asiento 650 |
| 5 | OK | Anulada la 575 (153,00): yogurt 10 → 15, aceite 10 → 13, agua 39 → 49; reversión del asiento 645; «Anulación de documento» |
| 6 | OK | Diciembre sin «Cerrar»; noviembre reabierto (preliminar con las mismas cifras) y vuelto a cerrar: VN 14.313,51, MC 3.422,86, UN −215,14; cuadra en inventario (5.803,49), ventas (14.824,80) y resultado |

**Observaciones del ensayo 2**
- Corregido en V13: la marca del gráfico decía «Régimen Régimen General» y se cortaba en el último mes; el paginador estaba en
  inglés.
- Anular y reabrir piden una segunda confirmación después del motivo (tarea anotada).
- El aviso de un código 2FA errado dice «Credenciales inválidas» y queda fijo (tarea anotada).
- Las cantidades en litros o kilos se ven como «10,000» junto a «39» de las unidades: si preguntan, son tres decimales.
- Chrome rellenó el login con una contraseña guardada: para la defensa, un perfil sin contraseñas guardadas.

**Fuera del recorrido** (la persona, 2026-12-10, sobre la misma base): desde Negocios, **desbloquear** al dueño,
**restablecer su 2FA** y **restablecer su clave** funcionaron.

**Ensayo 3 · 2026-12-10 · en voz alta** (la persona sola, segunda pasada de la decisión 299): los seis pasos en **5 minutos** y
todo coincidió con el guion. Observación: la defensa se centrará en los indicadores de ganancia y pérdida, es decir, cómo
el cajero registra lo del día y el dueño ve el resultado.

**Ensayo 4 · 2026-12-10 · momento A del guion corto** (en pantalla; la persona escribió la contraseña): registro, línea,
producto, compra de 10 por 60, venta de 1 y gasto de 10. El estado de resultados mostró **+4,00** (margen 40 %) y después
**−6,00**, como dice el guion. Se corrigieron los nombres cortados de los pasos del registro, la etiqueta «Mes de inicio»
y las ayudas encimadas del formulario de producto. Falta ensayarlo en voz alta, con el momento B, contra los 20 minutos.
