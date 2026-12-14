# Versiones de KETTAI

Cada vez que algo pasa a producción recibe un número de versión y queda anotado aquí. Sirve para
saber qué tiene cada teléfono (el menú de la app muestra «Versión 1.1.0 · a1b2c3») y para volver
atrás con una instrucción clara: «volver a la 1.1.0».

## Cómo se numera

`mayor.menor.arreglo`, por ejemplo `1.2.0`.

- **Arreglo** (1.1.0 → 1.1.1): correcciones que no cambian cómo se usa la app.
- **Menor** (1.1.0 → 1.2.0): algo nuevo o un cambio que la persona nota.
- **Mayor** (1.x → 2.0.0): un cambio grande, o uno que no se puede deshacer en los teléfonos.

El código corto que acompaña al número (por ejemplo `a1b2c3`) identifica la publicación exacta:
cambia cada vez que se publica, aunque el número sea el mismo.

## Cómo se saca una versión

1. Subir el número en `app.json` y `package.json`.
2. Escribir la entrada de la versión en este archivo, con sus tres partes (ver «Cómo se escribe cada versión»).
3. Guardar en Git y marcar la versión: `git tag -a v1.2.0 -m "…"`.
4. Publicar en este orden: base de datos, función de la IA, app. La publicación de la app limpia la memoria temporal (`--clear`): sin eso, el número nuevo no llega a la app.
5. Comprobar en un teléfono que el menú muestra la versión nueva.
6. Enviar la entrada de la versión al correo de KETTAI (kettaiapp@gmail.com), con el asunto «KETTAI · versión 1.2.0».

## Cómo se escribe cada versión

Una sola entrada por versión, con tres partes fijas. No hay un resumen para personas y otro para
quien programa: es el mismo texto, ordenado según quién lo necesita.

1. **Qué cambia para la persona.** En palabras de quien usa la app, sin términos técnicos.
2. **Qué cambia por dentro.** Qué partes se tocaron (app, base de datos, función de la IA, panel, página) y por qué.
3. **Notas para quien siga el trabajo.** Lo que no se deduce del código: decisiones tomadas, trampas encontradas, lo que quedó a medias y qué cuidado pide volver atrás. Es la parte pensada para Claude Code o para un desarrollador que llegue después.

## Dónde se publica

Los destinos están en `ambientes.json`: cada uno dice su dirección, qué base de datos usa, si es de pruebas (muestra una franja «PRUEBAS») y si avisa de una mudanza (muestra «KETTAI se muda a…» en Hoy).

- `npm run deploy`: publica en la dirección de GitHub.
- `npm run deploy:kettaiapp`: publica en app.kettaiapp.com (todavía no está abierta).
- Agregar `--solo-armar` al comando de `tools/publicar/publicar.cjs` deja la carpeta lista sin publicar.

Plan de ambientes: la dirección de GitHub pasará a ser pruebas, con su propia base, y app.kettaiapp.com será producción. Hasta entonces las dos usan la base actual.

## Cómo se vuelve a una versión anterior

- **App:** publicar de nuevo desde la marca de esa versión (`git checkout v1.1.0`, publicar y volver a la rama de trabajo). Los teléfonos la toman en unos 15 minutos.
- **Función de la IA:** volver a publicar en Supabase el archivo `supabase/functions/generate-plan/index.ts` de esa marca.
- **Base de datos:** no se deshace sola. Por eso los cambios de datos siempre agregan y nunca quitan ni renombran: así una app anterior sigue funcionando con la base nueva. Si hay que deshacer un cambio, se escribe una migración nueva.
- **Datos guardados en cada teléfono:** no vuelven atrás. Una versión que cambie su formato de forma incompatible es un cambio «mayor» y se avisa en su entrada.

## Historial

### 1.34.2 · 13 de diciembre de 2026

La IA ya no recibe deportes de semanas anteriores, y la semana armada el domingo muestra bien sus etiquetas. **En pruebas (GitHub) y en producción (app.kettaiapp.com) desde el 13 de diciembre.** La base de datos y la función `generate-plan` no cambian.

**Qué cambia para la persona**

- Un deporte marcado «solo esta semana» ya no llega a la IA en las semanas siguientes. Antes la IA lo veía y armaba como si jugaras ese día.
- El domingo en la noche, con la semana que viene ya armada, las etiquetas de cada día («Tren superior», «Además: pádel») y el deporte que se marca en un día corresponden a la semana que viene, no a la que termina.

**Qué cambia por dentro**

- `src/features/planner/aiRequest.ts`: el día se manda sin `sport`. Lo que vale para la semana va en `sportGuide`, `focus` e `intensity`, que ya se calculaban con la fecha correcta. La función `generate-plan` no usaba `sport` (solo `sportGuide`); `prompt.ts` no cambia.
- Pantallas: Hoy (`weekFocus` con `aheadMonday`), Semana (`weekFocus` y `activeSport` con `planDate`), la ficha del día (`activeSport`, `weekFocus`, `dayIntensity` y el editor de deportes con `shown`).
- Pruebas: `tests/upcoming.test.ts` (1 nueva; 237 en total).

**Notas para quien siga el trabajo**

- Qué pasó el 13-12-2026: la Semana 3 de Rodrigo salió con un resumen que decía «el pádel del lunes y del miércoles se respeta», aunque esa semana no marcó pádel. Su configuración guardaba dos pádel puntuales viejos (lunes 30-11 y miércoles 7-12) y el pedido a la IA los incluía tal cual (`...d`). Además, Semana mostraba el jueves como «Tren superior» (calculado con la fecha del domingo, cuando sí había pádel el miércoles), aunque sus ejercicios eran de piernas y cadera.
- Este error de la IA venía de antes (desde que existen los deportes); el de las etiquetas, de la 1.34.0.
- Pendiente de decidir: borrar de la configuración los deportes puntuales que ya pasaron.

### 1.34.1 · 13 de diciembre de 2026

Arreglo de la 1.34.0: la semana armada el domingo aparecía con días «cambiados», y volver a armarla armaba la semana que terminaba. **En pruebas (GitHub) y en producción (app.kettaiapp.com) desde el 13 de diciembre.** La base de datos y la función `generate-plan` no cambian.

**Qué cambia para la persona**

- La semana que viene, recién armada el domingo, ya no muestra días con «Hay que rehacer este día» sin motivo.
- «Volver a armar mi semana con IA», con la semana que viene ya armada (o el domingo desde las 21:00), vuelve a armar la semana que viene. Antes armaba la semana que terminaba y la guardaba encima.

**Qué cambia por dentro**

- `src/domain/week.ts`: `staleDays` compara la semana adelantada como si fuera su lunes (con `planningAt`), igual que se armó.
- `src/features/planner/useGenerateWeek.ts`: `generate` deriva a `generateUpcoming` si la rutina es de la semana que viene, o si es domingo desde las 21:00 y no es la preparación. `generateUpcoming` quedó definida antes que `generate`.
- Pruebas: `tests/upcoming.test.ts` (1 nueva; 236 en total).
- La base de datos y la función de la IA no cambian.

**Notas para quien siga el trabajo**

- Qué pasó el 13-12-2026: Rodrigo armó su Semana 3 a las 21:12 (con la 1.33.0 quedó esperando en `upcoming`). Con la 1.34.0 se vio de inmediato, pero las huellas de los días (`dayHashes`, que dependen de los deportes y zonas de cada semana) se habían calculado como lunes y se comparaban con la fecha del domingo: días marcados como cambiados. Al volver a armar (21:39), `generate` usó la fecha del domingo y guardó una Semana 2 encima de la 3. Su cupo no tiene límite, así que la Semana 3 se vuelve a armar con la app arreglada.
- Cualquier cálculo nuevo que dependa de la fecha y se haga sobre la rutina vigente debe usar `planDate(plan)` o `planningAt(aheadMonday(plan))`: el domingo en la noche la rutina puede ser de la semana que viene.

### 1.34.0 · 13 de diciembre de 2026

La semana armada el domingo en la noche pasa a verse de inmediato: la anterior ya no aparece. **En pruebas (GitHub) y en producción (app.kettaiapp.com) desde el 13 de diciembre.** La base de datos y la función `generate-plan` no cambian.

**Qué cambia para la persona**

- Apenas la IA termina de armar tu semana el domingo en la noche, Hoy y Semana muestran la semana nueva, con sus fechas (del lunes al domingo que vienen). Antes seguía viéndose la semana que terminaba hasta el lunes.
- En Hoy, la tarjeta dice **«Mañana, lunes»** con lo que toca ese día, y arriba aparece el ciclo y la semana nuevos.
- El recuadro «Tu Semana N está lista» ahora dice «Ya la ves en Hoy y en Semana».
- La sesión del domingo que quedara sin hacer ya no se ofrece: antes de armar, la app recuerda registrarla (eso no cambia).

**Qué cambia por dentro**

- `src/domain/week.ts`: `isFromPastWeek` solo cuenta como pasada una semana anterior (antes, cualquier semana distinta de la actual); nuevas `aheadMonday` (el lunes de una rutina cuya semana aún no empieza) y `planDate` (con qué fecha se muestran sus días).
- `src/domain/upcoming.ts`: `promoteUpcoming` pasa a vigente la semana que espera sin esperar al lunes; `upcomingFor` también reconoce la semana que ya pasó a vigente.
- `src/state/plan.tsx`: `saveUpcoming` guarda la semana nueva como vigente; `savePlan` anota los días planificados en la semana de la rutina si es la que viene.
- Pantallas: Hoy (`src/app/(tabs)/index.tsx`, ciclo y «Mañana, lunes»), Semana (`src/app/(tabs)/week.tsx`), la franja de días (`src/features/planner/WeekStrip.tsx`), la ficha del día (`src/app/day/[day].tsx`, fecha, ciclo y rehacer un día «como si fuera el lunes» con `planningAt`) y `src/features/planner/UpcomingWeekCard.tsx` (texto).
- Pruebas: `tests/upcoming.test.ts` (la prueba de la semana que espera se reescribió para el comportamiento nuevo; 235 en total).
- La base de datos y la función de la IA no cambian.

**Notas para quien siga el trabajo**

- Pedido de Rodrigo el 13-12-2026, al armar su tercera semana: «cuando se abre la ventana de nueva semana, ya no se debe mostrar la anterior». Decidió mostrar solo la nueva, también si quedaba una sesión del domingo sin hacer, porque la app ya la recuerda antes de armar.
- Una semana guardada en `upcoming` por la 1.33.0 o anterior (u otro teléfono con esa versión) se pasa a vigente al cargarla o al importarla de la nube.
- Una versión anterior que reciba de la nube una semana adelantada la ve como «de otra semana» hasta el lunes (pide armar). Como la app web se actualiza sola, dura poco.
- Probado en la app local (sin nube) el domingo a las 21:30, con una semana siguiente simulada: Hoy, la franja, Semana y la ficha del día muestran del 14 al 20 de diciembre. La IA real no se probó (no hay nube en local).
- Volver atrás: la 1.33.0 vería la semana adelantada como «de otra semana» hasta el lunes. Ningún dato se pierde.

### 1.33.0 · 4 de diciembre de 2026

Terminar un entrenamiento ya no se puede hacer por accidente: primero se pausa y desde la pausa se elige seguir o terminar. Nace del entrenamiento del 4 de diciembre, que se cortó dos veces y hubo que hacer en tres partes. **En pruebas (GitHub) y en producción (app.kettaiapp.com) desde el 4 de diciembre.** La base de datos y la función `generate-plan` no cambian.

**Qué cambia para la persona**

- La X de arriba a la izquierda ahora es **«Pausa»**. El reloj y el descanso se detienen mientras dura la pausa, y el rato en pausa no cuenta en el tiempo del entrenamiento.
- En la pausa, **«Continuar»** queda abajo, donde siempre está «Hecho»: un toque sin querer sigue entrenando. **«Terminar entrenamiento»** queda más arriba y no responde durante el primer segundo y medio.
- La pausa dice cuántas series se guardan si terminas, o que aún no hay nada registrado.
- El «atrás» del teléfono también abre la pausa (y desde la pausa, vuelve al entrenamiento).
- Saltar el último ejercicio, «Terminar entrenamiento» desde la lista y «Terminar por hoy» con dolor fuerte pasan por la misma pausa, con un aviso según el caso.
- Si la sesión duró menos de 5 minutos o las series se marcaron muy seguidas, la pregunta «¿Guardamos esta sesión?» ahora tiene **«Volver al entrenamiento»**: vuelves donde estabas, con todo lo registrado.

**Qué cambia por dentro**

- App: `src/app/workout/[day].tsx`. Estado `pause` (`{ at, reason: 'user' | 'skip' | 'pain' }`) y `pausedMs` en vez de `confirmEnd`/`endBySkip`; componente `PauseScreen`; la hoja de confirmar término que ocupaba la barra de abajo se quitó; `Summary` recibe `onBackToWorkout` (`backToWorkout` repone las series anteriores al cierre, suma el rato en el resumen como pausa y vuelve a `phase: 'work'`).
- `src/domain/workoutDraft.ts`: el borrador guarda `pausedMs` (opcional, así se leen los borradores de antes) y nueva función `activeMs` (tiempo entrenando sin pausas).
- Pruebas: `tests/workoutDraft.test.ts` (2 nuevas; 235 en total).
- La base de datos y la función de la IA no cambian.

**Notas para quien siga el trabajo**

- Qué pasó el 4-12-2026: la hoja «¿Terminar?» se abría con la X o con «atrás» (`useWebBack`, desde la 1.31.0) y su «Sí, terminar» quedaba justo donde está «Hecho». Un toque terminaba la sesión; con menos de 5 minutos, la pregunta de guardar no tenía salida. Las tres sesiones de ese día se fundieron a mano en producción en una sola (`smx9h7xfq`); las otras tres quedaron marcadas como borradas.
- `resume` se define antes de `useWebBack` porque el «atrás» lo llama; no usar una ref asignada en el render (el revisor de React lo marca como error).
- Probado en la app local (sin nube): pausa, reloj detenido, «Terminar» bloqueado al abrir, «atrás» abre la pausa, «Volver al entrenamiento» conserva las series. Rodrigo la probó en su teléfono el 4 de diciembre: funciona bien.
- Volver atrás no pide cuidado: un borrador con `pausedMs` lo lee bien una versión anterior (zod ignora el campo de más).

### 1.32.0 · 3 de diciembre de 2026

Segunda pasada de la revisión de uso (navegación, textos de botones y Android): menos pantallas sin salida, botones más fáciles de tocar, nombres iguales en toda la app y avisos antes de perder cambios. **En pruebas (GitHub) y en producción (app.kettaiapp.com) desde el 3 de diciembre.** Llegó a producción junto con la 1.30.0 y la 1.31.0; la función `generate-plan` quedó en su versión 35 en producción, publicada antes que la app.

**Qué cambia para la persona**

- La pregunta «¿Cómo llegas hoy?» tiene una X para salir sin empezar.
- Un enlace a un día, ejercicio o entrenamiento que no existe lleva a Hoy o a Ejercicios, en vez de mostrar una pantalla vacía.
- Al editar un dato del perfil o ajustar un día, salir con cambios sin guardar pregunta antes («¿Salir sin guardar?»).
- Al crear la cuenta, si el botón está apagado la app dice qué falta, y avisa que en la etapa de prueba las cuentas se aprueban una a una.
- En el AMRAP se pueden corregir las rondas completas al terminar.
- El temporizador abre de inmediato, sin esperar a que cargue la letra, y vibra en los cambios de fase en Android.
- Los botones chicos (opciones, pasos de «más/menos», casillas) crecieron a un tamaño cómodo para el dedo.
- Dentro del entrenamiento, los íconos de arriba llevan nombre («Lista», «HIIT»).
- En la ficha de un ejercicio, las series y el peso se presentan como «Referencia general»: manda tu rutina.
- En «Semana» se ve cuántas semanas con IA te quedan antes de tocar el botón.
- Un solo nombre para cada cosa: «Armar» (ya no «Generar» ni «Crear») la semana, «HIIT» para el temporizador, «Guardar», «Continuar» y «Volver a Hoy». «Ancla del ciclo» pasa a «Se repite para medir tu avance».
- «Estatura» pasa a «altura», «gemelos» a «pantorrillas» y «jalón con banda» a «tirón con banda».
- Los textos ya no asumen que eres hombre: «Con cansancio», «Es mi primera vez», «Ya puedes pasar a una kettlebell de…».
- En Android: pista para elegir el año de nacimiento en el calendario, y la mudanza de dirección explica cómo instalar la app.
- Avisos cortos al pie («Listo: el archivo quedó en tu carpeta Descargas») en vez de quedar sin respuesta.

**Qué cambia por dentro**

- App, nuevos: `src/components/Toast.tsx` (`showToast` y `ToastHost`, montado en `src/app/_layout.tsx`), `src/lib/unsavedGuard.tsx` (`useUnsavedGuard`, sobre `useWebBack`), `src/domain/aiQuota.ts` y `src/features/planner/useAiQuota.ts` (consulta la función `ai_quota` de la base, que ya existía; solo si hay sesión).
- App: `src/app/workout/[day].tsx` (X en la llegada, redirección si el día no existe, etiquetas de íconos, `goHome` para «Volver a Hoy»), `src/app/day/[day].tsx`, `src/app/exercise/[id].tsx`, `src/app/onboarding.tsx`, `src/app/timer.tsx`, `src/features/account/BackupSetup.tsx`, `src/features/workout/AmrapBlock.tsx`, `src/features/workout/useCues.ts` y `useCues.web.ts` (`buzz`), `src/features/account/MovedNotice.tsx`, y los componentes con tamaños mínimos de 44 (`src/components/ui.tsx`, `Chip.tsx`, entre otros).
- Página: `public/index.html`, `public/manifest.json` y `public/instalar.html` (ajustes para Android).
- Pruebas: `tests/aiQuota.test.ts` (4 nuevas; 233 en total).
- La base de datos y la función de la IA no cambian. `prompt.ts` no se tocó.

**Notas para quien siga el trabajo**

- Cada decisión está en `docs/Revision-espanol-neutro.xlsx`, hojas «Navegación», «UX-UI» y «Android», columna de decisión. Rodrigo decidió: enlaces rotos se redirigen sin mensaje (N-08); de la jerga solo se cambia «ancla del ciclo» (U-04); el temporizador se llama «HIIT» (U-10); A-14 se deja.
- «Volver a Hoy» en la web: `router.dismissTo('/')` no saca el entrenamiento del historial (el «atrás» volvía a entrar). `goHome` retrocede, espera al navegador y solo navega a Hoy si no quedó ahí. Entrando desde la pantalla del día, «atrás» desde Hoy muestra ese día.
- `useUnsavedGuard`: `dirty` debe seguir en true hasta llamar `release()`; si baja antes, el retroceso propio del gancho se cruza con `router.back()`.
- Al crear cuenta con un correo que ya existe no se envía el código solo: pasar por «Ya tengo cuenta» pide un consentimiento distinto.
- Falta probar en un Android real: A-08 (pantalla encendida en ahorro de batería), A-09 («atrás» entre pestañas), A-10 («atrás» después de crear cuenta), A-16 (volumen multimedia), A-18 (navegación por gestos) y A-21 (letra grande en el temporizador). Varios cambios de esta versión solo se revisaron con pruebas automáticas, no en pantalla.
- A-06 (que la app abra sin señal) quedó para una versión aparte: ver `docs/pendientes.md`.
- Los nombres de las opciones de cansancio cambiaron solo en la pantalla; lo guardado (`tired`, `very_tired`) es igual. Volver atrás no pide cuidado especial.

### 1.31.0 · 2 de diciembre de 2026

Revisión de uso en Android y español neutro: el botón «atrás» del teléfono ya no saca de la app a medio camino, la rutina del día se arma con un toque y los textos dejan los giros chilenos. **En pruebas desde el 2 de diciembre; en producción desde el 3 de diciembre, junto con la 1.32.0.**

**Qué cambia para la persona**

- En Android, el botón «atrás» del teléfono cierra lo que está abierto (menú, preguntas, avisos) o retrocede un paso del registro, en vez de salir de la pantalla. Durante un entrenamiento pregunta antes de salir.
- En Android, tirar la pantalla hacia abajo ya no recarga la app a mitad de un entrenamiento.
- «Armar la rutina de hoy» arma la rutina de inmediato; antes abría el día y había que tocar otro botón.
- Al saltar el último ejercicio que queda, la app pregunta si quieres terminar; antes quedaba una pantalla sin salida.
- En el registro, si «Continuar» está apagado, la app dice qué falta completar.
- La página de instalación muestra un botón «INSTALAR KETTAI» cuando el teléfono lo permite.
- El aviso de kettlebell más pesada abre solo el paso de la pesa, y «Completar mis datos» abre solo ese paso, no el registro entero.
- Al abrir un enlace directo a una pantalla interna aparece la flecha para volver.
- Español neutro: «elongar» pasa a «estirar» (el bloque se llama «Estiramiento»), «partir» a «empezar», «flectar» a «flexionar», «pararse» a «ponerse de pie», «banca» a «banco», «piso» a «suelo», «cola» a «cadera», «al tiro» a «al instante», entre otros. En el registro, «kinesiólogo» pasa a «fisioterapeuta».
- Las explicaciones que escribe la IA también van en español neutro.

**Qué cambia por dentro**

- App: `src/lib/webBack.ts` (nuevo), el gancho `useWebBack`, que captura el «atrás» del navegador. Lo usan `src/app/onboarding.tsx`, `src/app/workout/[day].tsx`, `src/components/HeaderMenu.tsx`, `src/components/ConfirmDialog.tsx` y `src/features/onboarding/CareZonesStep.tsx`.
- App: `src/app/day/[day].tsx` se separa en `DayScreen` y `DayBody` y acepta el parámetro `armar` para armar la rutina al entrar; `src/app/(tabs)/index.tsx` lo envía.
- App: `src/app/_layout.tsx` declara `unstable_settings = { anchor: '(tabs)' }`.
- Página: `public/index.html` (`overscroll-behavior-y: none`) y `public/instalar.html` (manifiesto y botón de instalación).
- App: 131 filas de la revisión de textos cambiadas en `src/` (ejercicios, registro, explicaciones, guías). Las pruebas de `tests/bodyProgress.test.ts` se ajustaron a los textos nuevos (229 en total).
- Función de la IA: `supabase/functions/generate-plan/prompt.ts` pide «español neutro (sin modismos de ningún país)» en vez de «español de Chile» y dice «estiramiento» en vez de «elongación». La rúbrica del juez del banco (`tools/banco/judge.ts`) pide lo mismo.
- La base de datos no cambia.

**Notas para quien siga el trabajo**

- Cada decisión de texto está en `docs/Revision-espanol-neutro.xlsx` (hoja «Detalle», columna «Decisión»). Rodrigo decidió **dejar** «liviano», «tirón», «remate», «tetillas», «caliper», «cancha» y «balanza».
- Términos y Privacidad (`src/content/terms.ts`, `src/app/privacy.tsx`) no se tocaron: sus filas quedaron como «Pendiente con el abogado» (incluye «kinesiólogo», «entregar información» y las menciones a Chile).
- `useWebBack` agrega una entrada al historial del navegador mientras algo está abierto. Antes de navegar con `router` hay que esperar `release()`; si no, la navegación se cruza con el «atrás» propio.
- No se pudo comprobar en el computador: un Android real, la instalación desde `instalar.html`, el «atrás» dentro de `ConfirmDialog`, el aviso de kettlebell más pesada y los pasos de una persona nueva después de crear la cuenta. Hay que probarlos en un teléfono Android con la dirección de pruebas.
- Detalle conocido: con la pregunta «después del calentamiento» abierta, el «atrás» muestra la confirmación de salida recién después de responderla.
- Los comentarios del código siguen diciendo «elongación» en algunos archivos; no se ven en la app.
- Las instrucciones nuevas se probaron en el banco (corrida «espanol-neutro», ver `docs/banco-resultados.md`): sin faltas graves del revisor de reglas, sin «elongación» ni giros chilenos en las respuestas. **Orden para producción: primero la función de la IA, después la app.** Publicar `generate-plan` en producción es decisión de Rodrigo.
- Volver atrás no pide cuidado especial: no cambia el formato de lo guardado en el teléfono ni la base.

### 1.30.0 · 2 de diciembre de 2026

Zonas que cuidas: la persona marca en una figura del cuerpo dónde le molesta, y la app habla de molestias, no de lesiones. **En pruebas desde el 2 de diciembre; en producción desde el 3 de diciembre, junto con la 1.32.0.**

**Qué cambia para la persona**

- «Lesiones y condiciones» pasa a ser «¿Qué zonas quieres cuidar?»: una figura del cuerpo (de hombre o de mujer según el perfil, de frente y de espalda) con puntos para tocar, y la misma lista en botones debajo. Ya no hay nombres médicos.
- Hombro y rodilla preguntan «¿Cuándo te molesta?», con dos casos cada uno; se pueden marcar los dos.
- Zona nueva: espalda alta.
- Sello «Protección activada»: dice qué zonas se están cuidando en la pantalla de zonas (con cuántos ejercicios quedan fuera), en la rutina de cada día, en Hoy y en Mi perfil.
- Con tres zonas o más, avisa que las rutinas tendrán menos variedad. No hay tope.
- Al quitar una zona, sus ejercicios vuelven de inmediato.
- El día «Lesión» se llama «Cuidado». Al llegar con una molestia, la app pregunta «¿Dónde te molesta?» y «¿Cuánto te molesta?».
- Ya no se elige movimiento por movimiento qué evitar: basta con marcar la zona.
- Términos y Privacidad nuevos (versión del 2 de diciembre de 2026): hablan de molestias y de zonas, y aclaran que «Protección activada» no es una garantía. Quien ya había aceptado los anteriores verá el aviso para leer y aceptar los nuevos.

**Qué cambia por dentro**

- App: `src/domain/careZones.ts` (nuevo) define 11 zonas como una capa visual sobre las condiciones de siempre. Lo que se guarda en el perfil, lo que filtra los ejercicios y lo que recibe la IA no cambia de forma.
- App: `src/features/onboarding/BodyZonePicker.tsx` y `CareZonesStep.tsx` (nuevos) reemplazan el contenido de `ConditionsStep`; `src/components/ProtectionNotice.tsx` (nuevo) es el sello, usado en `src/app/day/[day].tsx` y en Hoy.
- App: condición nueva `upper_back_pain` en `src/domain/catalog.ts` (evita carga sobre cuello y trapecios, brazos sobre la cabeza y rotación de columna con carga).
- App: textos de «lesión» a «cuidado» o «zona que te molesta» en semana, explicaciones, rutina por reglas, respaldo y descarga en Excel.
- Función de la IA: `CONDITION_NAMES` en `supabase/functions/generate-plan/prompt.ts` suma «Dolor de espalda alta (dorsal)». Las instrucciones no cambian.
- App: `src/content/terms.ts` (`TERMS_VERSION` pasa a `2026-12-02`) y `src/app/privacy.tsx`. El mismo texto, con los cambios marcados y las preguntas, está en `docs/KETTAI-textos-legales-para-abogado.docx`.
- Pruebas: `tests/careZones.test.ts` (229 en total). La base de datos no cambia.

**Notas para quien siga el trabajo**

- **Orden para publicar: primero la función de la IA, después la app.** Con la función anterior, el pedido de quien marque espalda alta se rechaza como adulterado (la lista de nombres es cerrada).
- La espalda alta repite movimientos de cuello y hombro por decisión de Rodrigo; está pendiente de validar con el médico (hoja «Espalda alta (propuesta)» de `docs/KETTAI-lesiones-para-medico.xlsx`). Los remos y acarreos no quedan fuera: no existe un movimiento a evitar para ellos.
- Los nombres médicos (`name` en `MEDICAL_CONDITIONS`) se conservan porque son lo que recibe la IA y lo que valida la función; la persona ya no los ve.
- Quien había ajustado a mano sus movimientos a evitar conserva su ajuste (`setZoneCases` no pisa una condición que ya estaba), pero ya no tiene pantalla para cambiarlo.
- Los textos legales siguen siendo un borrador sin revisión de abogado. En las advertencias se conservó «lesión» a propósito («no trata lesiones», «riesgo de lesión», «no responde por lesiones»), igual que en la pregunta de seguridad «cirugía o lesión importante en los últimos 3 meses». Si el abogado cambia el texto, hay que subir `TERMS_VERSION` otra vez.
- En pruebas la función `generate-plan` quedó en su versión 9 (subida con el conector de Supabase; se comprobó que lo enviado es idéntico a los tres archivos del proyecto). En producción sigue la anterior.
- Los puntos de la figura van en coordenadas del dibujo de `react-native-body-highlighter` (`DOTS` y `VIEW_BOX` en `BodyZonePicker.tsx`), puestos a ojo: si la librería cambia sus dibujos, hay que revisarlos.
- Volver atrás no pide cuidado especial, salvo que quien haya marcado espalda alta quedaría con una condición que la app anterior no conoce.

### 1.29.1 · 30 de noviembre de 2026

Arreglo: el filtro de los textos de la IA también quita dos frases que inventaban el pasado.

**Qué cambia para la persona**

- Debajo de los ejercicios ya no aparecen frases como «Mismo peso de 12 kg y 12 reps» o «menos repeticiones que antes», que comparaban con datos que no eran los tuyos. Lo de la última vez lo sigue diciendo la app con tus registros.

**Qué cambia por dentro**

- App: `src/domain/aiText.ts` suma «que antes» y «mismo peso» a la lista `CLAIM` (reemplazan a «igual que antes» y «como antes», que ya quedan cubiertas). Tres casos nuevos en `tests/aiText.test.ts` (224 pruebas en total).
- Resultados del banco: corrida «arreglos-1-29» (`tools/banco/corridas/arreglos-1-29/`) y su lectura en `docs/banco-resultados.md`.
- La función de la IA y la base de datos no cambian.

**Notas para quien siga el trabajo**

- La corrida «arreglos-1-29» (6 personas, 8 semanas, USD 5,35; banco en 74,33 de 80) confirmó las versiones 1.26.0 a 1.29.0. A la persona no le llegaron balísticos (p07), subidas de volumen tras algo que costó (la IA lo propuso 39 veces) ni Fuerza que cargue la rodilla tras llegar con dolor. De 78 frases inventadas que citó el juez, con este ajuste queda visible solo «peso cómodo», que no es falla.
- El juez evalúa la respuesta de la IA antes de la guardia: no ve los arreglos de volumen ni de textos. Para medirlos hay que mirar las sesiones simuladas (lo que hizo la persona).
- Idea abierta: un «fue mucho» a mitad de semana no cambia los días siguientes de esa semana (5 casos en el banco). Solo actúa el «¿Cómo llegas hoy?».
- Vuelta atrás: publicar la app desde `v1.29.0`.

### 1.29.0 · 30 de noviembre de 2026

Las explicaciones de la IA ya no inventan lo que hiciste: eso lo dice la app con tus registros.

**Qué cambia para la persona**

- Debajo de cada ejercicio, de la nota de la IA quedan solo las frases de técnica o propósito (por ejemplo «Baja en 3 s, sube rápido»). Se quitan las que hablan del pasado, de cambios («subimos», «una serie menos») o de cómo llegas.
- En Fuerza, si no queda nota, la app pone lo que hiciste la última vez con tus datos reales: «La última vez: 2 × 10 · 12 kg, esfuerzo 7».
- El resumen de la IA en Semana sale más corto: sin frases sobre el pasado, sin ejercicios que no están en tu semana y sin nombrar otra semana o ciclo que el real. Si no queda nada, no se muestra; la explicación que arma la app no cambia.

**Qué cambia por dentro**

- App: nuevo `src/domain/aiText.ts` con `withoutClaims` (filtra frase por frase con una lista de palabras del pasado y de cambios, sin tildes ni mayúsculas), `cleanSummary` y `lastTimeNote`.
- `guardAiPlan` (`src/domain/aiGuard.ts`) limpia las notas de la IA al empezar, antes de poner las suyas (las de la guardia sí hablan de la última vez y son ciertas); al final pone `lastTimeNote` en la Fuerza sin nota y limpia el resumen.
- `explainWeek` no repite «La última vez: …» en la lista de cambios, que ya muestra la dosis anterior.
- Pruebas nuevas en `tests/aiText.test.ts` (224 en total).
- La función de la IA, sus instrucciones y la base de datos no cambian. Las semanas por reglas no pasan por el filtro: sus textos los arma la app.

**Notas para quien siga el trabajo**

- Viene de la falla de explicaciones del banco (317 medias y 6 graves en «despues»; 212 en las corridas de deportes y control). La regla en `prompt.ts` («citar solo números del historial») no bastó.
- Medido sobre 1.409 notas guardadas del banco: 600 quedan igual, 247 se recortan y 562 se quitan. De 86 resúmenes, unos 30 quedan vacíos.
- El filtro es por palabras: puede dejar pasar una invención redactada de otra forma o quitar una frase cierta. Si una frase de técnica se pierde, revisar la lista `CLAIM`.
- Idea pendiente: pedirle a la IA en `prompt.ts` que no escriba del pasado ahorraría tokens de salida, pero requiere publicar `generate-plan` (decisión de Rodrigo).
- No se revisó con una respuesta real de la IA ni se volvió a correr el banco.
- Vuelta atrás: publicar la app desde `v1.28.0`. No hay datos que deshacer; las semanas ya guardadas mantienen sus textos.

### 1.28.0 · 30 de noviembre de 2026

Si la semana pasada llegaste con dolor en una zona, la semana nueva no la carga en Fuerza.

**Qué cambia para la persona**

- Si en «¿Cómo llegas hoy?» marcaste dolor moderado o fuerte en una zona (rodilla, hombro, espalda baja, etc.), la Fuerza de la semana siguiente va sin ejercicios que carguen esa zona. Vale para la semana que arma la IA y para la de respaldo.
- Una molestia leve no cambia la semana: solo se avisa ese día, como antes.
- La Lesión y la Elongación no cambian: ayudan a la zona.
- Si la semana siguiente llegas sin dolor, todo vuelve.
- En «¿Por qué esta semana?» aparece «La semana pasada llegaste con dolor en rodilla: esta semana la Fuerza va sin ejercicios que carguen esa zona. Si ya no duele, la próxima semana vuelven.» Solo se muestra si la Fuerza de verdad quedó sin esos ejercicios.

**Qué cambia por dentro**

- App: nuevo `src/domain/zones.ts` con las zonas del cuerpo, `loadsZone` y `zoneLabel` (antes en `checkIn.ts`, que ahora los reexporta) y las nuevas `arrivalPainZones` y `arrivalRestIds`. Se movieron para que el generador los use sin una importación circular.
- `restingIds` en `src/domain/generator.ts` junta el descanso de piernas tras dolor fuerte (`legsRestIds`) con el del dolor al llegar. Lo usan el generador por reglas y `buildAiRequest`, que ya no le ofrece esos ejercicios a la IA para Fuerza. Si la IA igual los pusiera, la semana se descarta y se arma por reglas.
- `explainWeek` (`src/domain/explain.ts`) recibe `now` (el lunes para el que se armó la semana) y suma la línea; la pantalla Semana se lo pasa.
- Pruebas nuevas en `tests/arrivalPain.test.ts` (220 en total).
- La función de la IA y la base de datos no cambian.

**Notas para quien siga el trabajo**

- Viene de la falla «dolor_ignorado» del banco (8 graves en «despues», persona c06 con dolor de rodilla al llegar).
- La ventana es desde el lunes de la semana anterior, igual que `legsRestIds`. Cuenta aunque al día siguiente haya dicho «mejor».
- Las zonas cargan por banderas y por músculo principal: con dolor de rodilla salen todas las sentadillas y zancadas. Probado en las siete zonas: la Fuerza nunca queda vacía. Detalle pendiente: con rodilla, el hueco de piernas lo llena un ejercicio de brazos y no un puente o un peso muerto.
- No se revisó en el navegador ni se volvió a correr el banco.
- Vuelta atrás: publicar la app desde `v1.27.0`. No hay datos que deshacer.

### 1.27.0 · 30 de noviembre de 2026

Si a la persona le costó un ejercicio, la semana siguiente ese ejercicio no sube de volumen.

**Qué cambia para la persona**

- En Fuerza, si la última vez un ejercicio no se completó, tuvo esfuerzo 9,5 o más, la sesión terminó con «Fue mucho» o «Con lo justo», se hizo modificado, un lado costó más o hubo dolor, la semana siguiente ese ejercicio trae como máximo las series que se hicieron esa vez.
- Si dijo «Fue mucho» las dos últimas veces, va una serie menos (nunca menos de 2, salvo que haya hecho menos).
- Tras dos semanas o más sin entrenar, se retoma con lo de la última vez: tampoco suben las repeticiones, el tiempo ni el peso.
- Si la última sesión fue «Fue mucho» o se vuelve de una pausa, un día de Fuerza intenso no suma ejercicios aunque sobre tiempo.
- La explicación del ejercicio dice el motivo real, por ejemplo «Sin subir series: la última vez te costó demasiado».
- A veces la Fuerza puede quedar un poco más corta que los minutos elegidos: se prefiere eso a subirle la carga a quien dijo que no pudo.

**Qué cambia por dentro**

- App: `holdVolume` y `backFromPause` en `src/domain/progression.ts`. Se aplican al final, después del ajuste a los minutos, tanto a lo que entrega la IA (`guardAiPlan`, `src/domain/aiGuard.ts`) como a la semana por reglas (`applyProgression`, `src/domain/generator.ts`).
- En la guardia de la IA, con «Fue mucho» en la última sesión o una pausa, el día intenso se ajusta a los minutos como moderado (no suma ejercicios y su tope de series baja en uno).
- Pruebas nuevas en `tests/holdVolume.test.ts` (217 en total). Una reproduce el caso del banco: sin la regla, la IA dejaba 3 series tras esfuerzo 10 con 2; con la regla quedan 2.
- La función de la IA y la base de datos no cambian.

**Notas para quien siga el trabajo**

- Viene de la falla J2 del banco de pruebas (16 graves: p07 hombre de 70, c03 siempre «fue mucho», c09 vuelve tras una pausa). Rodrigo pidió no subir la carga cuando a la persona le fue mal.
- Antes, la guardia limitaba peso y repeticiones pero no las series, y `fitPart` suma series para llenar los minutos. Por eso `holdVolume` va después de `fitPart`: si va antes, el ajuste al tiempo las devuelve.
- Las series «de la última vez» son las registradas sin formato (no HIIT ni AMRAP). Si la explicación ya hablaba de dolor o molestia, se conserva.
- No se volvió a correr el banco. Una corrida con p07, c03 y c09 costaría unos 3 USD (van 68,97 de 80).
- Vuelta atrás: publicar la app desde `v1.26.0`. No hay datos que deshacer.

### 1.26.0 · 30 de noviembre de 2026

Quien parte de cero y tiene más de 65 años entrena sin ejercicios con impulso (swing, clean, snatch y similares).

**Qué cambia para la persona**

- Si en el perfil la condición física es «Principiante» y la fecha de nacimiento da 66 años o más, la semana no trae ejercicios balísticos: ni la que arma la IA, ni la de respaldo, ni al cambiar un ejercicio.
- Su camino con la kettlebell («Progreso → Ver tu camino») salta los pasos con impulso: tras la base pasa al press militar, luego al peso muerto a una mano y termina en la levantada turca. Los pasos saltados se ven más tenues, con la etiqueta «No va en tu plan», y el texto de arriba explica por qué.
- En Progreso, «Siguiente» muestra el próximo paso de su camino, no un swing.
- Para el resto de las personas no cambia nada.

**Qué cambia por dentro**

- App: `noBallistics` y `SENIOR_AGE` (65) en `src/domain/experience.ts`. `filterExercisesForUser` (`src/domain/filter.ts`) agrega la marca `ballistic` a lo que se evita; como ese filtro alimenta las reglas, los candidatos que se le ofrecen a la IA y el cambio de ejercicio, la IA nunca ve un balístico.
- Fila técnica (`src/domain/ladder.ts`): los pasos 5, 6, 7, 10 y 12 a 15 llevan `impulse`. `ladderStep` acepta `noImpulse`: avanza al siguiente paso que sí va, y ante dolor retrocede a uno que sí va. Nuevos `stepInPlan` y `nextLadderStep`. `cycleInfo` le pasa `noImpulse` según el perfil.
- Pantallas: `src/app/camino.tsx` y `src/app/progress.tsx`.
- Pruebas nuevas en `tests/seniorBallistics.test.ts` (212 en total). Una comprueba que los pasos con `impulse` sean justo los balísticos del catálogo.
- La función de la IA y la base de datos no cambian.

**Notas para quien siga el trabajo**

- Es una excepción decidida por Rodrigo al principio de «manda la sensación de la persona, no la edad». Motivo: en el banco de pruebas la IA le ponía swing y hike pass a un principiante de 70 años (perfil p07, 9 fallas graves).
- La edad se calcula con la fecha del teléfono (`clockDate()`): la persona deja de recibir balísticos sola el día que cumple 66. Sin fecha de nacimiento no se aplica.
- Si después cambia su condición a «Intermedio» o «Avanzado», vuelve la fila completa; el paso se recalcula con su historial.
- Revisado en el navegador (sin nube) con un perfil de 70 años y en pruebas. No se volvió a correr el banco.
- Vuelta atrás: publicar la app desde `v1.25.0`. No hay datos que deshacer.

### 1.25.0 · 30 de noviembre de 2026

La semana siguiente se arma desde el domingo en la noche, para dejarla lista antes de dormir.

**Qué cambia para la persona**

- El domingo desde las 21:00 (hora del teléfono), en «Hoy» aparece «Arma tu Semana N · parte el lunes…», con la pregunta «¿Tienes algún deporte la semana que viene?». La rutina del domingo sigue igual.
- Si el domingo tenía una sesión en la app y no está marcada como lista, al tocar el botón aparece primero un recordatorio: «Ir a la sesión de hoy» o «Armar igual». La IA usa lo que quedó registrado.
- Ya armada, el recuadro dice «Tu Semana N está lista» y muestra cada día con sus ejercicios y minutos. El lunes a medianoche pasa sola a ser la semana vigente.
- Si la IA no responde, no hay conexión o ya se usó el cupo, el domingo no se guarda nada: el lunes se arma como siempre.
- Quien no usa el domingo no nota cambios: el lunes a las 00:00 el botón aparece como antes. Los textos que decían «la próxima se activa el lunes» ahora dicen «el domingo desde las 21:00».
- Arreglo: si ya entrenaste hoy y después cambiaste ese día, «Hoy» muestra «Hoy ya entrenaste» en vez de pedir rehacer el día.

**Qué cambia por dentro**

- Base de datos: migración `0013_ai_week_from_sunday.sql`. La semana del cupo de IA (`ai_quota`, que usa `reserve_ai_generation`) empieza el domingo a las 12:00 hora de Chile en vez del lunes a las 00:00. Aplicada en pruebas y producción. Las estadísticas del panel siguen por semana de lunes a domingo.
- App: `src/domain/clock.ts` (`planningAt`): mientras se arma la semana siguiente, todo el dominio calcula como si ya fuera el lunes (ciclo, descarga, deportes puntuales, zonas, huellas de los días). Las funciones de dominio usan `clockDate()`/`clockNow()` como fecha por defecto.
- `StoredWeekPlan` suma `forWeek` y `upcoming` (la semana siguiente, guardada dentro de la vigente para que viaje con el respaldo). `src/domain/upcoming.ts` la guarda y la pasa a vigente; `PlanProvider` lo revisa al cargar, al importar de la nube, al volver a la app y cada minuto. `isFromPastWeek` recibe la rutina y usa `forWeek`.
- Pantallas: `UpcomingWeekCard` (nueva), `WeekCard`, `WeekSports` y `SportSection` (reciben la semana para la que se anota), «Hoy». `useGenerateWeek` suma `generateUpcoming`.
- Pruebas nuevas en `tests/upcoming.test.ts` (207 en total). Una compara lo armado el domingo con `planningAt` contra el reloj simulado en el lunes: sale idéntico.
- La función de la IA no cambia.

**Notas para quien siga el trabajo**

- Corte del cupo a mediodía y no a las 21:00: la app decide con la hora del teléfono y el servidor con la de Chile; así un teléfono hasta 9 horas adelantado igual cae en la semana nueva. Lo único que cambia de lado es una consulta del domingo entre 12:00 y 21:00 (casi imposible).
- Una función de dominio nueva que use la fecha de hoy debe usar `clockDate()`/`clockNow()`; si usa `new Date()`, la semana armada el domingo saldría con la fecha del domingo.
- Caso conocido: el deporte de un día se guarda en la configuración de ese día de la semana. Si el domingo se anota un deporte para el domingo siguiente, reemplaza el de hoy.
- Revisado en el navegador con el reloj simulado (sin nube): recuadro, recordatorio, error de IA, semana lista y paso a vigente. La consulta real a la IA el domingo no se probó antes de publicar.
- Vuelta atrás: publicar la app desde `v1.24.0` y volver a crear `ai_quota` como en `0012_ai_usage.sql`. Una semana siguiente ya guardada se pierde (la versión anterior ignora `upcoming`) y el lunes se arma como antes.

### 1.24.0 · 30 de noviembre de 2026

Otros deportes: la semana de Fuerza se arma alrededor del pádel, el fútbol o lo que la persona juegue.

**Qué cambia para la persona**

- En «Semana», al ajustar un día, aparece «¿Otro deporte este día?». Se elige entre 15 deportes (pádel, fútbol, correr, ciclismo, tenis, natación…) o «Otro», con minutos, qué tan fuerte (suave, normal o intenso), cuándo respecto de la Fuerza (antes, después o separado) y si se repite todas las semanas o solo esa.
- La Fuerza se acomoda: el día del deporte y el día antes van sin piernas (y el día después, si fue intenso); con el deporte antes o después, la Fuerza baja de exigencia y evita lo que el deporte carga (por ejemplo, nada sobre la cabeza antes del pádel). Con pádel, tenis o escalada, sin remate de brazos ese día.
- Al anotar un deporte, la app rehace al tiro ese día y los vecinos que cambian, sin gastar IA.
- En «Hoy», antes de «Armar mi semana con IA», aparece «¿Tienes algún deporte esta semana?» con los que ya están.
- Con la semana armada, el botón «Reajustar mi semana con IA» rehace solo los días que faltan. Gasta una de las semanas con IA del plan; si no quedan, avisa y la semana queda como está.
- Arreglo: al rehacer un día cuya zona cambió (por ejemplo, de tren inferior a superior), ya no quedan solo dos ejercicios de Fuerza: la sesión se completa.

**Qué cambia por dentro**

- App: `src/domain/sports.ts` (catálogo por marcas de carga, `activeSport`, `avoidsLegs`, `sportFlags`, `sportIntensityCap`, `sportGripDay`, `sportGuide`); `DayConfig.sport`; `weekFocus` intercambia zonas y `dayIntensity` aplica el tope; el generador filtra lo que el deporte carga (no en la elongación) y, si eso deja menos de 8 de Fuerza, lo ignora; `pickMain` completa la sesión si un fijo se cae o quedan menos de 3. Pantallas: `SportSection`, `WeekSports`, `WeekCard`, día y semana; `neighbors.ts` y `readjust.ts`.
- `dayConfigHash` ordena los campos como al leer la semana guardada (la huella no cambia al recargar).
- IA: `aiRequest` manda `sportGuide` por día; `aiGuard` rehace con reglas la parte que no respete lo que se evita. En `prompt.ts`, una regla nueva «Otro deporte»: la IA sigue la guía también en el calentamiento y no sube series ese día. Función `generate-plan` publicada en pruebas y producción.
- Banco de pruebas: 4 personas con deporte (`s01` a `s04`), revisión automática del deporte y ruta de carpetas arreglada para Windows. Corridas «deportes», «control-movilidad» y «deportes-regla» (USD 10,86); resultados en `docs/banco-resultados.md`.
- Pruebas nuevas en `tests/sports.test.ts` y `tests/readjust.test.ts` (200 en total).
- Sin cambios en la base de datos.

**Notas para quien siga el trabajo**

- El agarre no se prohíbe como movimiento: casi todo con kettlebell lo usa y dejaba el día sin Fuerza. Va solo como indicación a la IA y como «sin remate de brazos».
- Un deporte puntual guarda el lunes de su semana (`week`) y deja de contar la semana siguiente; uno que se repite no tiene fecha.
- «Reajustar» no necesita cambios en Supabase: el límite lo pone `reserve_ai_generation` con el plan de cada persona (panel).
- La contraseña del banco ahora vive en `tools/banco/.token` del computador de Rodrigo; su huella está en el secreto `BENCH_TOKEN_SHA256` de kettai-pruebas.
- Pendiente posible: armar la semana siguiente desde el domingo en la tarde (hoy el botón aparece a la medianoche).
- Vuelta atrás: publicar la app y la función desde `v1.23.0`. Los deportes guardados en la semana se ignoran (el campo `sport` no lo conoce la versión anterior).

### 1.23.0 · 29 de noviembre de 2026

Día de Movilidad nuevo, también para quien tiene una lesión, y ningún ejercicio repetido en el mismo día.

**Qué cambia para la persona**

- El día de Movilidad tiene dos partes. Primero un calentamiento corto (5 a 8 minutos): marcha en el lugar y círculos o balanceos de las articulaciones. Después la movilidad: primero movilidad activa (gato-camello, rotación torácica, «el mejor estiramiento del mundo») y al final elongación de zonas grandes. Ya no lleva un bloque de elongación aparte.
- Quien tiene una lesión también puede elegir Movilidad. En «Mi perfil», cada día libre ofrece Descanso, Lesión, Movilidad y Elongación (en dos filas de dos), con un contador de minutos para cada tipo. En «Semana», al ajustar un día, también aparece Movilidad.
- Ningún ejercicio se repite entre las partes de un mismo día. Antes, por ejemplo, un estiramiento podía salir en Movilidad y otra vez en Elongación.
- «¿Por qué esta sesión?» explica el día de Movilidad, en vez de hablar de la lesión.

**Qué cambia por dentro**

- Datos del día (`DayConfig`): marca opcional `mobility`. El día de Movilidad usa el bloque `prehab` con esa marca, sin `cooldown`. Al elegir días, `DayChoice` acepta la parte `mobility` (`MOBILITY_DAY`, `dayTypeParts`).
- `effectiveDay` (en `week.ts`): sin lesión, todo día de apoyo con `prehab` y sin Fuerza se lee como Movilidad. Así los días guardados antes se arman de la forma nueva sin migrar datos.
- Reglas (`generator.ts`, `mobilityDay`): primero arma el bloque de movilidad y después el calentamiento, apuntando a esas mismas zonas. En todos los días, una parte no repite lo que ya salió en otra.
- Tiempo (`timeBudget.ts`): en Movilidad, el calentamiento es un cuarto del día, entre 5 y 8 minutos.
- IA: `buildAiRequest` no le pide los días de Movilidad, y `guardAiPlan` los agrega armados por reglas. La función `generate-plan` no cambió.
- Pantallas: perfil (`WeekStep`), ajustes del día, rutina del día, entrenamiento (el bloque se llama «Movilidad»), calendario y explicación del día.
- Pruebas nuevas en `tests/mobilityDay.test.ts` (189 en total).
- Sin cambios en la base de datos.

**Notas para quien siga el trabajo**

- La huella de cada día (`dayConfigHash`) depende del orden de los campos. Al recargar, la semana se lee con el esquema y sus campos quedan en ese orden. Por eso `applyDayChoice` entrega el día en el orden del esquema (`inSavedOrder`); sin eso, un día de Movilidad recién armado aparecía como «cambió». Un campo que se agregue a mano con `{ ...cfg, campo }` tiene el mismo riesgo.
- El revisor de los casos fijos de la IA solo revisa los días que se le pidieron a la IA, así que no revisa los de Movilidad.
- Vuelta atrás: publicar la app desde `v1.22.0`. Los días marcados como Movilidad quedarían como días de Lesión: la marca `mobility` se ignora y el día no tiene elongación. Habría que volver a elegirlos.

### 1.22.0 · 29 de noviembre de 2026

Los días de Lesión y de Elongación ya no comparten el tiempo.

**Qué cambia para la persona**

- En «Mi perfil» (y al crear el perfil), el contador «Minutos por día de apoyo» se separó en dos: «Minutos por día de Lesión» (o de Movilidad, si no hay lesiones) y «Minutos por día de Elongación». Cada uno aparece solo si hay días de ese tipo.
- Así puedes, por ejemplo, darle 30 minutos a la lesión y 10 a elongar.

**Qué cambia por dentro**

- App: `WeekStep` en `src/features/onboarding/steps.tsx` lleva minutos por tipo de día (`strength`, `care`, `stretch`) en vez de uno compartido para los días de apoyo. Ambos contadores usan el mismo rango de antes (`EXTRA_MINUTES`, 10 a 40).
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Cada día ya guardaba sus propios minutos (`availableMinutes`); lo único que los igualaba era el contador compartido de esta pantalla.
- Cada contador parte desde los minutos del primer día de su tipo. Si no hay días de ese tipo, parte en 20.
- Vuelta atrás: publicar la app desde `v1.21.0`. No deja nada a medias en los teléfonos.

### 1.21.0 · 26 de noviembre de 2026

La IA que arma la semana, probada con 39 personas simuladas durante 8 semanas, y corregida con lo que se encontró.

**Qué cambia para la persona**

- Las semanas de muchos días con lesión (por ejemplo 4 de fuerza, 2 de rodilla y 1 de elongación) ya no se caen a la rutina por reglas: antes la respuesta de la IA se cortaba en 3 de cada 8 semanas.
- Si quedó muy pesado un ejercicio en la semana de descarga, la semana siguiente no sube su peso.
- Si marcaste alertas de salud al empezar, la IA lo sabe: sin cierres HIIT ni AMRAP, sin semana de máxima intensidad, y te recuerda el visto bueno médico.
- La IA retrocede cuando no completas un ejercicio con esfuerzo máximo (antes podía subirle volumen), y vuelve más suave después de una pausa.
- Las explicaciones de cada ejercicio son más cortas y solo citan datos tuyos reales.
- Si la IA propone un peso que no tienes, se usa el más cercano que sí tienes, en vez de dejarlo sin peso.
- La postura de la paloma ya no aparece si evitas apoyar las rodillas.
- Con 5 días de fuerza, la rutina por reglas ya no pone «Clean & press» en el día de piernas.

**Qué cambia por dentro**

- Función de la IA (`supabase/functions/generate-plan`): tope de salida 32.000 tokens con streaming (`messages.stream(...).finalMessage()`); vale el último texto si respondió el modelo de respaldo. `cleanRequest` deja solo las claves que manda la app y rechaza (400) condiciones, restricciones o alertas fuera del catálogo. Instrucciones nuevas en `prompt.ts`; `sanitize` elige el peso propio más cercano.
- App: `aiRequest.ts` manda `profile.healthAlerts` y, de las sesiones de descarga, también lo que costó demasiado; `progression.ts` (`hardLog`, `lastSessionOf`); `generator.ts` (en la semana dividida no entra nada de otra zona); `stretch_pigeon` con la bandera `kneeling`.
- Banco de pruebas en `tools/banco` y función `bench-claude` solo en el proyecto de pruebas. Resultados en `docs/banco-resultados.md`.
- Pruebas nuevas en `tests/aiServerCheck.test.ts` y `tests/deload.test.ts` (182 en total).
- Sin cambios en la base de datos.

**Notas para quien siga el trabajo**

- Los tokens de salida incluyen el razonamiento interno de Claude: la semana escrita ocupa ~5.500 y el resto es razonamiento, que crece con lesión, dolor e historial.
- La función lleva una copia de los nombres del catálogo de condiciones, restricciones y alertas. Si se agrega una a `src/domain/catalog.ts`, hay que agregarla en `prompt.ts` y publicar la función ANTES que la app (si no, la función rechaza los pedidos de quien la marque). `tests/aiServerCheck.test.ts` avisa si no coinciden.
- La función se puede publicar antes que la app: acepta pedidos sin `healthAlerts`.
- Pendiente: las explicaciones todavía inventan cosas a veces, y el principiante de 70 años recibe balísticos.
- Vuelta atrás: publicar la función y la app desde `v1.20.0`. No deja nada a medias en los teléfonos.

### 1.20.0 · 25 de noviembre de 2026

Cuerpo más fácil de leer: el semáforo va por escalones y el historial muestra todo lo de cada día.

**Qué cambia para la persona**

- **Camino al verde, por escalones:** en rojo, la meta es el amarillo; en amarillo, el verde. Cada índice es una barra desde donde partiste hasta la bandera de la meta, con lo recorrido pintado y el «% del escalón».
  - Si subes de color, la tarjeta lo celebra («Subiste de rojo a amarillo»).
  - Si vuelves a un color peor, lo dice en rojo.
  - El título resume cuántos índices van mejorando.
- **Historial:** un día por fila, con la fecha, el día de la semana, lo que mediste y tu peso. Al tocar un día se abre todo:
  - Peso e índices.
  - La cinta.
  - Los pliegues en mm, el % de grasa y los kilos de grasa y de masa magra.
  - Cada dato con su cambio desde la medición anterior.
- **Borrar** quedó dentro del día y pide confirmación. Borra el peso, la cinta y los pliegues de esa fecha.
- En «La cinta se cierra», la palabra «Abdomen» ya no se corta en el iPhone.

**Qué cambia por dentro**

- App: `src/domain/bodyProgress.ts` (escalón de cada índice: `stage` con `from`, `goal`, `progress`, `climbed` y `fell`), `src/features/body/BodyProgress.tsx`, `src/domain/bodyHistory.ts` (días con su cambio respecto de la medición anterior), `src/features/body/BodyHistory.tsx` y `src/app/(tabs)/body.tsx`.
- Pruebas en `tests/bodyProgress.test.ts` y `tests/bodyHistory.test.ts` (176 en total).
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Las metas por escalones las pidió Rodrigo para no desanimar: con la meta en el verde, el IMC y el % de grasa avanzaban muy poco.
- Si un índice sube de rojo a amarillo, la barra nueva parte en el borde del amarillo y no en el valor inicial.
- En el historial, cada dato se compara con su propia medición anterior, aunque sea de otro día: el peso con el peso anterior y los pliegues con los pliegues anteriores.
- Vuelta atrás: publicar desde `v1.19.0`. No deja nada a medias en los teléfonos.

### 1.19.0 · 25 de noviembre de 2026

La pantalla «Con cinta» queda solo para la cinta.

**Qué cambia para la persona**

- En Cuerpo → «Con cinta» ya no se pide el peso ni aparece el «IMC calculado». Quedan tórax, abdomen, cintura y cadera.
- El peso se registra en «Solo el peso», que sigue mostrando el IMC mientras escribes. En la pantalla principal de Cuerpo, el IMC se calcula con el último peso registrado.
- La nota de abajo va en dos párrafos: «Todo es opcional: registra solo lo que mediste.» y «Cintura: bajo el ombligo, donde va el cinturón.».

**Qué cambia por dentro**

- App: `src/app/body/new.tsx`. Con `type=tape` se muestran solo los perímetros, y la vista previa del IMC queda solo con `type=weight`.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Al guardar medidas de cinta, el peso va en `null` y `mergeIntoDay` lo ignora, así que no borra el peso registrado ese mismo día.
- Vuelta atrás: publicar desde `v1.18.0`. No deja nada a medias en los teléfonos.

### 1.18.0 · 25 de noviembre de 2026

Tu camino con la kettlebell: una fila de 15 pasos, de la bisagra al snatch, que la app sigue por dentro y que la persona ve como un mapa. Además, 8 ejercicios nuevos con su video.

**Qué cambia para la persona**

- La técnica con kettlebell avanza por 15 pasos: bisagra de cadera, peso muerto, sentadilla goblet, remo a una mano, hike pass, swing con pausa, swing a dos manos, press militar, peso muerto a una mano, swing a una mano, levantada turca, clean, clean y press, tirón alto y snatch. Antes eran 6 etapas que solo ordenaban los balísticos.
- Cada paso se gana con 2 entrenamientos marcando «Pude mantener la técnica», sin dolor, y un tiempo mínimo según el riesgo: los 4 primeros en la misma semana; hike pass y swing con pausa, 1 semana; del swing a dos manos a la levantada turca, 2 semanas; del clean al snatch, 4 semanas. Con dolor se baja un paso; en la semana de descarga no se sube. Lo ganado no se pierde.
- Cada persona parte donde dice estar: «Nunca la he usado» en el paso 1, «Conozco lo básico» en el swing a dos manos (paso 7) y «La domino» con el clean abierto (paso 12).
- El ejercicio del paso que toca entra siempre en la semana, aunque no sea del bloque de potencia (por ejemplo, el press o la levantada turca).
- «Pude mantener la técnica» se pregunta también en la goblet, el remo, el press y la levantada turca.
- Todo día con trabajo de cadera parte con un ejercicio de bisagra en el calentamiento, para todos los niveles. Hay versiones sin implemento: a la pared, con manos en los muslos y buenos días sin peso.
- Pantalla nueva «Tu camino con la kettlebell»: los 15 pasos en 4 tramos, el tuyo destacado, y en cada uno para qué sirve, la clave técnica, cómo se gana el siguiente y el video. Se abre desde Progreso, desde la ficha de cada ejercicio de la fila («Paso N de 15») y desde un aviso que aparece una sola vez en Hoy al cumplir la primera semana.
- Progreso muestra «Paso X de 15» y qué falta para el siguiente.
- Los demás ejercicios con kettlebell se abren con su familia: la bisagra con el peso muerto, la sentadilla con la goblet, el tirón con el remo y lo que va al hombro o sobre la cabeza con el press. Las variantes explosivas fuera de la fila (push press, jerk, swing con dos pesas) se abren al completarla.
- Ejercicios nuevos, cada uno con su video: peso muerto a una mano, peso muerto a una pierna con las dos manos, clean desde el suelo, hike pass, bisagra de cadera a la pared, bisagra con manos en los muslos, buenos días sin peso y peso muerto a una pierna sin peso.
- Se corrigió que quien partía sin experiencia perdiera el swing al llegar al swing a una mano.

**Qué cambia por dentro**

- `src/domain/ladder.ts` (nuevo): la fila (`LADDER`), `ladderStep` (el paso según la partida y el historial), `ladderOpen` (qué ejercicio con kettlebell está abierto: paso, familia, prerrequisitos del catálogo y una dificultad que sube con lo ganado) y los textos para la IA y Progreso. Reemplaza `A_STAGES`, `unlockedA` y `techniqueStage` de `strength.ts`.
- `cycle.ts`: `stage` es ahora el paso de la fila (1 a 15) y la descarga frena la subida. `experience.ts`: nuevas partidas.
- `generator.ts`: lo abierto sale de `ladderOpen`; el paso actual va primero y se asegura en el día (`ensureCurrent`); un fijo de la fila que quedó atrás da lugar al del paso nuevo; la bisagra se fuerza en el calentamiento para todos.
- IA: `aiRequest.ts` filtra con la fila y agrega la fila a la guía del ciclo (`ladderGuide`) y la marca `ladderSteps`; `aiGuard.ts` agrega el paso actual y la bisagra si la IA no los puso. La función de la IA no cambia.
- `finisher.ts`: el circuito usa la fila. `workout/[day].tsx`: la casilla de técnica en los pasos de la fila.
- Pantallas: `src/app/camino.tsx` (nueva), `src/content/ladderGuide.ts` (textos aprobados), enlaces en `progress.tsx`, `exercise/[id].tsx` y `(tabs)/index.tsx`.
- Catálogo: 8 ejercicios nuevos (190 en total) y sus videos en `youtubeVideos.ts`.
- Pruebas: `tests/ladder.test.ts` (nueva) y ajustes en `aiCases`, `evaluation4` y `experience`. Pruebas: 170, todas pasan.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Las respuestas grabadas de la IA (`tests/ia-grabadas`, 13-11) son de antes de la fila: su `stage` es de las 6 etapas antiguas, y el revisor de casos les salta la regla de la fila (se distingue por `ladderSteps`). Conviene volver a grabarlas con llamadas reales, con el OK de Rodrigo.
- Los amigos que ya entrenaban: quien respondió «Nunca la he usado» vuelve a la base hasta confirmar bisagra, goblet y remo con la casilla nueva (unos días); quien respondió «Conozco lo básico» sube al swing a dos manos.
- Sin marcar la casilla, la sesión no cuenta para subir, pero tampoco borra lo confirmado.
- El aviso de Hoy se marca como visto en cada teléfono (`seen-ladder-intro.v1`); no viaja con el respaldo.
- La infografía de los 15 pasos está en el Canva de KETTAI («KETTAI · Tu camino con la kettlebell (15 pasos)»), con los mismos textos de `ladderGuide.ts`.
- Vuelta atrás: publicar desde `v1.17.0`. El paso se deduce del historial; no queda nada guardado que estorbe a la versión anterior.

### 1.17.0 · 25 de noviembre de 2026

La semana de descarga ya no cuenta para decidir la carga siguiente, y no pregunta cuántas repeticiones más podías. Además, 5 videos más cortos.

**Qué cambia para la persona**

- Entrenamiento en semana de descarga: después de cada ejercicio de fuerza ya no aparece «¿Cuántas repeticiones más podías hacer?». Se muestra «¡Listo!» con la explicación «Semana de descarga: no buscamos tu límite, así que no te preguntamos cuántas más podías». La pregunta de dolor sigue igual.
- Al empezar el ciclo siguiente, el peso y las repeticiones parten de la última semana normal (la 3), no de la descarga. El dolor marcado en la descarga sí cuenta.
- Videos más cortos (ninguno pasa de 4 minutos): peso muerto con kettlebell (14:44 → 3:09), sentadilla pistol (13:33 → 1:00), flexión esfinge (5:06 → 0:43), swing con dos kettlebells (4:55 → 2:21) y salto a banco (4:44 → 0:17).

**Qué cambia por dentro**

- `src/domain/cycle.ts`: el recorrido de semanas pasa a `walkCycle`, que además anota las semanas de descarga; `markDeload` marca con `deload: true` las sesiones hechas en ellas (incluida la semana en curso). La marca se deduce del historial y no se guarda (`schema.ts`: campo opcional `deload`).
- `progression.ts` (`lastSessionOf`, `topStreak`) trata la descarga como un día elegido: solo cuenta su dolor. `lastWeightOf` (generator) prefiere el peso de una semana normal.
- Marcan el historial al entrar: `generateDayByRules`, `generateWeekByRules`, `guardAiPlan`, `buildAiRequest` (a la IA solo va el dolor de la descarga) y el aviso de pesa más pesada (`kettlebellAdvice`).
- `src/app/workout/[day].tsx`: en descarga no se muestra la pregunta de esfuerzo (`rpe` queda vacío).
- `src/data/youtubeVideos.ts`: 5 videos cambiados. Prueba nueva: `tests/deload.test.ts`. Pruebas: 160, todas pasan.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- La descarga se detecta igual que la semana del ciclo: depende de `plannedByWeek` y de la configuración de la semana. Una descarga no cumplida se repite y sus sesiones también se marcan.
- Si la descarga baja el peso, `lastWeightOf` solo lo usa si no hay otra referencia.
- El gráfico de Progreso (`progress.ts`) todavía muestra las sesiones de descarga; no se tocó.
- Regla de videos: 4 minutos o menos (anotada en `youtubeVideos.ts`).
- Vuelta atrás: publicar desde `v1.16.1`. No deja nada a medias en los teléfonos.

### 1.16.1 · 24 de noviembre de 2026

Video en los 3 ejercicios nuevos de las rutinas rápidas.

**Qué cambia para la persona**

- «Ángeles en la pared», «Extensión torácica sobre toalla» y «Desplazamientos laterales con salto de preparación» ahora muestran un video de YouTube en su ficha, como el resto de los ejercicios.

**Qué cambia por dentro**

- App: solo `src/data/youtubeVideos.ts`, con 3 entradas nuevas (`wall_angel`, `stretch_thoracic_towel` y `lateral_shuffle`). Con esto, los 182 ejercicios del catálogo tienen video. Pruebas: 156, todas pasan.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Los videos se eligieron por búsqueda y Rodrigo los aprobó el 24-11-2026. Se comprobó que existen y que se pueden ver dentro de la app (`playableInEmbed`). Si un video se borra en YouTube, la ficha queda sin video: basta con cambiar el código en ese archivo.
- Solo el de «Ángeles en la pared» tiene el título en español. Para los otros dos no se encontró uno bueno en español.
- Vuelta atrás: publicar desde `v1.16.0`. No deja nada a medias en los teléfonos.

### 1.16.0 · 24 de noviembre de 2026

«Activación para el fútbol» más corta: 5 ejercicios en unos 5 minutos.

**Qué cambia para la persona**

- La rutina rápida «Activación para el fútbol» pasa de 6 ejercicios y 7 minutos a 5 ejercicios y unos 5 minutos: jumping jacks, balanceo lateral de pierna, «el mejor estiramiento del mundo», sentadilla sin peso y desplazamientos laterales con salto de preparación.
- Salen el balanceo de pierna adelante-atrás y el equilibrio a una pierna. Entran los desplazamientos laterales, que preparan para los cambios de dirección.
- La tarjeta ahora dice «Cadera, piernas y cambios de dirección».

**Qué cambia por dentro**

- App: solo `src/domain/quickRoutines.ts` (lista de ejercicios y zona de la rutina `football`). No hay ejercicios nuevos: `lateral_shuffle` entró en la 1.15.0. Pruebas: 156, todas pasan.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Rodrigo pidió que las activaciones duren unos 5 minutos. Con 5 ejercicios, el mínimo de las rutinas rápidas, cada ejercicio a un lado cuesta el doble de tiempo; por eso quedó un solo balanceo. Se eligió el lateral por los aductores, la zona de las molestias de ingle típicas del fútbol.
- La rutina sigue la línea del FIFA 11+, pero no es el programa completo: le faltan los nórdicos y los saltos, que necesitan compañero o más tiempo.
- Vuelta atrás: publicar desde `v1.15.0`. No deja nada a medias en los teléfonos.

### 1.15.0 · 24 de noviembre de 2026

Rutina rápida nueva: «Activación para el pádel».

**Qué cambia para la persona**

- En Ejercicios, bajo «¿Qué necesitas hoy?», hay una tarjeta nueva: «Activación para el pádel». Son 5 ejercicios en unos 4 minutos, para hacer en la cancha antes de jugar: jumping jacks, movilidad de muñecas, círculos de brazos, «el mejor estiramiento del mundo» y desplazamientos laterales con salto de preparación.
- «Desplazamientos laterales con salto de preparación» es un ejercicio nuevo del catálogo. Si alguien no debe saltar, la app le dice que solo se desplace de lado.
- «Prevenir el codo de tenista» subió una fila, para que «Activación para el pádel» y «Después de jugar pádel» queden lado a lado.

**Qué cambia por dentro**

- App: `src/domain/quickRoutines.ts` (rutina `padel_warmup` y orden de las tarjetas), `src/features/routines/tones.ts` (tono `gold` e ícono `flash-outline`) y `src/data/exercises.extra.warmup-prehab.ts` (ejercicio `lateral_shuffle`, bloque de calentamiento, con la bandera `jumping`). El catálogo pasa de 181 a 182 ejercicios. Pruebas: 156, todas pasan.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Rodrigo pidió que las activaciones sean cortas, de unos 5 minutos. Por eso son 5 ejercicios, que es el mínimo de las rutinas rápidas (`tests/quickRoutines.test.ts`).
- No hay un estudio de calentamiento hecho para el pádel. La rutina sigue la evidencia general (moverse, movilidad dinámica y el gesto del deporte) y apunta a lo que más se lesiona en pádel: codo, hombro y piernas al moverse de lado.
- `lateral_shuffle` entra al catálogo general, así que el plan semanal también lo puede elegir para el calentamiento. No tiene video todavía.
- La rotación externa de hombro con banda quedó fuera, porque las rutinas rápidas no piden más equipo que una colchoneta.
- Vuelta atrás: publicar desde `v1.14.2`. No deja nada a medias en los teléfonos.

### 1.14.2 · 24 de noviembre de 2026

«Retomar» un entrenamiento sin terminar vuelve a funcionar desde Hoy.

**Qué cambia para la persona**

- Si sales del entrenamiento a mitad de camino, la tarjeta de Hoy «Tienes un entrenamiento sin terminar» vuelve a ofrecer «Retomar». Antes decía, sin razón, «Ya no se puede retomar (cambió la rutina o pasó mucho tiempo)», aunque hubieran pasado segundos, y obligaba a hacer el día en dos sesiones.

**Qué cambia por dentro**

- App: `src/features/workout/draft.tsx` (`UnfinishedWorkoutCard`). La tarjeta comparaba con la hora en que se abrió la pestaña Hoy, que queda abierta mientras se entrena; esa hora era anterior al inicio del entrenamiento y `canResume` lo rechazaba (`now >= startedAt`). Ahora usa como mínimo la hora del último registro (`savedAt`).
- `src/features/planner/aiRequest.ts`: `cycleInfo` recibe la fecha de referencia. Una prueba de los casos fijos de la IA fallaba según el día. Sin efecto en la app. Pruebas: 156, todas pasan.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- No usar `Date.now()` directo en el render: el lint (`react-hooks/purity`) lo rechaza. Por eso la hora sale de `max(apertura, savedAt)`.
- La pantalla del entrenamiento ya usaba la hora actual; el error estaba solo en la tarjeta de Hoy.
- Vuelta atrás: publicar desde `v1.14.1`. No deja nada a medias en los teléfonos.

### 1.14.1 · 23 de noviembre de 2026

Semáforo en el entrenamiento y «Día fuerte» explicado con claridad.

**Qué cambia para la persona**

- Entrenamiento: el reloj de la sesión va en un marco verde («estás entrenando») y el descanso, en un marco amarillo, con el tiempo del descanso también en amarillo. El amarillo es distinto del ámbar de «¿Duele?» y del «Sí», que siguen significando cuidado.
- «¿Por qué esta sesión?»: «Día fuerte» ahora dice «hoy van todas las series que te tocan», y «Día moderado», «una serie menos que tu día fuerte, para recuperarte».
- Esa línea solo aparece si la semana combina días fuertes y moderados. Si todos los días de fuerza son fuertes, ya no se muestra, porque no aporta.

**Qué cambia por dentro**

- App: `src/theme.ts` (colores `rest`, `restSoft` y `goodSoft`), `src/app/workout/[day].tsx` (marcos `clockFrame` y `restFrame`), `src/domain/explain.ts` (textos y `weekMixed`) y `src/app/day/[day].tsx` (calcula si la semana alterna). Prueba nueva: `tests/explainIntensity.test.ts`. Pruebas: 156 en total.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- El verde del semáforo es solo para el tiempo de entrenamiento; el descanso usa `colors.rest` (amarillo limón). No usar `colors.warning` para el descanso: es el color del dolor y los avisos.
- `weekMixed` se calcula con `dayIntensity` sobre los días de Fuerza activos (sin los de fuerza suave). Los días moderado y suave siempre muestran su línea.
- Vuelta atrás: publicar desde `v1.14.0`. No deja nada a medias en los teléfonos.

### 1.14.0 · 23 de noviembre de 2026

La pantalla del entrenamiento rediseñada: el ejercicio en grande, las acciones siempre a mano y el reloj de la sesión a la vista.

**Qué cambia para la persona**

- El reloj grande de la sesión sigue arriba; se achica durante el descanso o cuando se abre una hoja, para que todo quepa.
- El ejercicio actual va en un solo panel: el número grande con «segundos» o «repeticiones» al lado, el lado que toca, el peso y una tarjeta de técnica con la figura del cuerpo y hasta tres claves.
- «Hecha» y las acciones (Ajustar, ¿Duele?, No puedo y Saltar) quedan fijas abajo, sin tener que bajar a buscarlas.
- El descanso se muestra en el mismo panel, con el tiempo en verde, «Siguiente: …», «+15 s» y «Terminar descanso». Ya no aparece «Empezar cuenta».
- «¿Te dolió esa serie?» tiene No y Sí del mismo tamaño, sin que Sí parezca marcado.
- «¿Sentiste molestia o dolor?» muestra los niveles como tarjetas parejas, con escala de «Menos» a «Más».
- «No puedo» se rediseñó: primero el motivo en tarjetas con ícono; después «Hazlo más fácil» como opción principal y, si prefieres, Cambiarlo o Saltarlo por hoy.
- «A continuación» solo aparece cuando el siguiente ejercicio es otro.

**Qué cambia por dentro**

- App: `src/app/workout/[day].tsx` (diseño de la pantalla, barra fija, descanso dentro del panel, hojas de dolor y de «No puedo»), `src/features/workout/ChoiceTiles.tsx` (modo `bare` para usar las tarjetas dentro de una hoja) y `src/features/workout/PainControls.tsx` (opciones del mismo ancho).
- La lógica no cambia: lo que se guarda de cada serie, la progresión y las respuestas son las mismas. Pruebas: 154 en total.
- Casos fijos de la IA: `avoidedIds` y `buildAiRequest` reciben la fecha de referencia (`now`), así la prueba «Dolor fuerte en un ejercicio la semana pasada» usa la fecha del caso y no la de hoy. Fallaba desde el 23-11 porque el dolor quedaba a más de 14 días. En la app no cambia nada: por defecto es la fecha de hoy.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Se armó en la rama `rediseno-entrenamiento`, probada en pruebas con los comentarios de Rodrigo, y se unió a main sin cambios.
- El tamaño del reloj depende del alto de la pantalla (`COMPACT_HEIGHT` = 900): en 812 px de alto el reloj medio queda sobre la barra fija. Si se agrega algo al panel, revisar en ese alto.
- `barOpen` (hoja abierta) y `actionsOpen` (barra de acciones) definen el espacio al final del contenido; si se agrega otra hoja, sumarla a `barOpen`.
- Vuelta atrás: publicar desde `v1.13.1`. No deja nada a medias en los teléfonos.

### 1.13.1 · 21 de noviembre de 2026

Las preguntas del inicio de la sesión con el mismo diseño de «¡Lo lograste!».

**Qué cambia para la persona**

- «¿Cómo llegas hoy?»: título centrado, una línea en rojo («Tu sesión se ajusta a cómo llegas») y cuatro tarjetas con ícono (Con energía, Normal, Cansado y Con dolor o molestia, esta última en ámbar).
- «¿Dónde te duele?»: cada zona es una tarjeta con la figura del cuerpo y la zona marcada en rojo.
- «¿Cuánto te duele?»: la zona elegida bajo el título y Leve, Moderado y Fuerte como tarjetas con su descripción y una escala de «Menos» a «Más».
- «¿Cómo te sientes ahora?» (después de calentar, si llegaste cansado): tarjetas con ícono y escala.
- Las opciones y lo que hace la app con cada respuesta no cambian.

**Qué cambia por dentro**

- App: `src/features/workout/ChoiceTiles.tsx` (nuevo: las tarjetas con ícono o dibujo, escala y nota), usado en `src/features/workout/CheckInPanel.tsx` y en la pantalla final de `src/app/workout/[day].tsx`.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Las preguntas de la sesión comparten `ChoiceTiles`: un cambio de diseño se hace en un solo lugar.
- La figura de cada zona usa los músculos de `ZONES` (`src/domain/checkIn.ts`) y `ZONE_VIEW` elige si se ve de frente o de espalda.
- Vuelta atrás: publicar desde `v1.13.0`. No deja nada a medias en los teléfonos.

### 1.13.0 · 21 de noviembre de 2026

«¿Cómo estuvo hoy?» con cuatro respuestas y una pantalla final con más carácter.

**Qué cambia para la persona**

- Al terminar, «¿Cómo estuvo hoy?» es una escala de cuatro pasos, de más suave a más exigente: Me quedé con ganas, Bien, Con lo justo y Fue mucho. Son tarjetas con ícono y una línea «Más suave – Más exigente».
- «Con lo justo» es nuevo: la próxima vez se mantiene la carga, sin subir ni quitar series. «Bien» reemplaza a «Justo».
- Bajo el título aparece una línea que resume la sesión: «Moviste 896 kg en 26 min», o en un día sin pesas, «26 min y 15 series para tu cuerpo».
- Solo se muestran los datos con valor (un día de movilidad ya no muestra «0 repeticiones» ni «—»), y las calorías pasan a ser una tarjeta.
- En «Mi progreso», «Terminaste «justo»» pasa a «Terminaste «bien»» y se cuentan las veces «con lo justo».

**Qué cambia por dentro**

- App: `src/domain/schema.ts` (`tight` en `Feeling`), `src/domain/progression.ts` (con `tight` se mantiene la carga; `feltTooMuch` lo cuenta, así la guardia de la IA tampoco sube), `src/app/workout/[day].tsx` (pantalla final), `src/domain/progress.ts` y `src/app/progress.tsx` (conteo), `src/features/account/excelExport.ts` (nombres en el Excel). Pruebas: 154 en total.
- Función de la IA (`supabase/functions/generate-plan/index.ts`): las instrucciones describen la escala y piden mantener la carga con `tight`. Publicada el 21-11 en pruebas (versión 5) y en producción (versión 32), antes de esta versión de la app.
- Sin cambios en la base de datos.

**Notas para quien siga el trabajo**

- `right` conserva su sentido: lo guardado como «Justo» significaba «bien», por eso solo cambió el texto. «Con lo justo» es un valor nuevo (`tight`) para no mezclar registros antiguos con el nuevo significado.
- En la función de pruebas, `usage.ts` quedó con un comentario sin las palabras «como antes»; no cambia el funcionamiento y se corrige al publicar la función de nuevo.
- Vuelta atrás: publicar la app desde `v1.12.0`. Una app anterior no reconoce `tight`: al cargar el historial deja fuera las sesiones con «Con lo justo» (`salvageList`), así que conviene no volver atrás si ya hay sesiones con esa respuesta. La función nueva funciona igual con la app anterior.

### 1.12.0 · 19 de noviembre de 2026

Desbalance entre lados: si un lado te cuesta más en un ejercicio a un lado, la app lo cuida.

**Qué cambia para la persona**

- Al terminar un ejercicio de Fuerza a un lado (por ejemplo, el Z-press), aparece «¿Un lado te costó más? (opcional)» con Izquierdo, Derecho e Iguales. Si no marcas nada, todo sigue igual.
- Si marcas un lado, la próxima vez ese ejercicio no sube de peso ni de repeticiones: la carga espera a que el lado débil alcance al otro.
- Mientras dure, el ejercicio dice «Empieza por tu lado izquierdo y haz las mismas repeticiones con el derecho», y al terminar pregunta «Tu lado izquierdo venía costando más. ¿Cómo estuvo hoy?».
- Se apaga solo: con «Iguales» dos sesiones seguidas, o haciendo el ejercicio tres veces sin marcar nada. Con un «Iguales», la carga vuelve a progresar.

**Qué cambia por dentro**

- App: `src/domain/balance.ts` (nuevo: lado débil vigente, apagado y consejo), `src/domain/progression.ts` (la carga se mantiene con un lado marcado; `feltTooMuch` lo cuenta, así la guardia de la IA tampoco sube), `src/domain/schema.ts` (`weakSide` opcional en cada serie), `src/app/workout/[day].tsx` y `src/features/workout/PainControls.tsx` (pregunta y consejo). Pruebas en `tests/weakSide.test.ts` (153 en total).
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Nació del Z-press de Rodrigo: 12 kg, derecha bien, izquierda perdía técnica a las 6. Bajar las repeticiones ya hacía que la carga no subiera; esto agrega saber qué lado y el consejo.
- Solo existe si la persona lo marca. Se pregunta solo en ejercicios de Fuerza con `laterality: 'unilateral'`.
- Quedan para después: una serie extra para el lado débil si el desbalance sigue, y sugerir consultar a un profesional si la diferencia es grande o viene con dolor.
- Vuelta atrás: publicar desde `v1.11.1`. El campo nuevo es opcional: una app anterior lo ignora.

### 1.11.1 · 19 de noviembre de 2026

Las zonas que propone el día salen de sus ejercicios de Fuerza.

**Qué cambia para la persona**

- Al abrir «Rehacer o ajustar este día», las zonas marcadas son las de los ejercicios de Fuerza que armó la app o la IA (por ejemplo, piernas, pecho y espalda). Antes podían aparecer zonas que la persona había tocado en una versión anterior, sin relación con sus ejercicios.
- Si cambias las zonas y después vuelves a las propuestas, regresan exactamente los mismos ejercicios de antes, no otros.
- Con zonas elegidas, cada ejercicio es principalmente de esas zonas: con hombros y brazos ya no entran ejercicios que son sobre todo de core.

**Qué cambia por dentro**

- App: `src/app/day/[day].tsx` (zonas propuestas desde los ejercicios, vuelta a la rutina original), `src/domain/generator.ts` (`strengthGroups`, armado por zona principal primero, fijos desde la rutina propuesta), `src/domain/schema.ts` (dos campos opcionales más en la rutina del día), `src/domain/week.ts` (`DEFAULT_MAIN_GROUPS`). Pruebas en `tests/chosenDay.test.ts` (148 en total).
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- La zona principal de un ejercicio es la primera de su `muscleGroups`.
- Al elegir zonas, la rutina guarda `proposedGroups` y `proposedMain` (la Fuerza que había armado la app o la IA). Sirven para mostrar lo propuesto, volver a esos mismos ejercicios y mantener las anclas del ciclo en `weekLocks`.
- Las zonas guardadas en la configuración de la semana vuelven a las de siempre al rehacer un día: solo inclinan levemente las reglas. Así se limpia lo que dejó guardado la versión 1.10.0 cuando la persona tocaba las zonas.
- Un día elegido con la 1.11.0 no tiene `proposedMain`: al volver a las zonas propuestas, la Fuerza se elige de nuevo.
- Vuelta atrás: publicar desde `v1.11.0`.

### 1.11.0 · 19 de noviembre de 2026

Día elegido por la persona: si cambias las zonas de Fuerza de un día, ese día se arma con las que elegiste.

**Qué cambia para la persona**

- En «Rehacer o ajustar este día», la parte «Zonas a trabajar» ahora sí manda: si cambias las zonas que propone la app (por ejemplo, de piernas, pecho y espalda a hombros y brazos), la Fuerza de ese día se arma con ellas. Antes «Rehacer con estos ajustes» dejaba los mismos ejercicios.
- Antes de confirmar aparece un aviso: ese día queda a tu elección, cuenta como sesión y kilos movidos pero no para tu progresión, tus lesiones y molestias se siguen cuidando, y la próxima semana vuelve a armarse con las reglas.
- En la rutina del día se lee «Armado con las zonas que elegiste».
- Vale solo para ese día. Si vuelves a elegir las zonas de la app, el día vuelve a las reglas.

**Qué cambia por dentro**

- App: `src/app/day/[day].tsx` (zonas, aviso, rehacer), `src/domain/generator.ts` (armado por zonas elegidas, sin fijos), `src/app/workout/[day].tsx` (marca la sesión), `src/domain/progression.ts`, `src/domain/strength.ts`, `src/domain/progress.ts` y `src/features/planner/aiRequest.ts` (el día elegido no cuenta para la progresión), `src/domain/schema.ts` (dos campos opcionales). Pruebas en `tests/chosenDay.test.ts` (147 en total).
- Sin cambios en la base de datos ni en la función de la IA. El día lo rehace la app con sus reglas, sin IA.

**Notas para quien siga el trabajo**

- Decisión de Rodrigo: por defecto mandan las reglas de la app y la IA; cambiar las zonas es una opción bajo la responsabilidad de la persona y solo para ese día.
- La rutina guarda `chosenGroups` y la sesión, `chosenByUser`. La configuración de la semana conserva las zonas de la app, para que la semana siguiente vuelva a las reglas.
- Lo que no cuenta: subir cargas o repeticiones (`lastSessionOf`, `topStreak`), la etapa técnica, «mejoraste» y el historial que ve la IA. Lo que sí cuenta: la sesión, la racha, los kilos movidos, la variedad y siempre el dolor que se marque.
- El armado reparte los ejercicios entre las zonas elegidas, por turnos, con los mismos cuidados de siempre (lesiones, molestias, lugar, nivel, etapa técnica y balísticos) y evitando lo hecho en los últimos días. Un día elegido no deja fijos para la semana.
- Vuelta atrás: publicar desde `v1.10.0`. Los campos nuevos son opcionales: una app anterior los ignora.

### 1.10.0 · 18 de noviembre de 2026

«Tu avance» en Cuerpo: cuatro maneras de ver cómo cambias, para bien o para mal.

**Qué cambia para la persona**

- En Cuerpo, después de «Registrar», aparece «Tu avance» con cuatro tarjetas:
  - **Lo que la balanza no ve:** cuánto cambió el peso, la grasa y la masa magra entre la primera y la última medición con caliper, con una línea para cada una.
  - **La cinta se cierra:** cada medida de la cinta, de la primera a la última, y el total en centímetros.
  - **Camino al verde:** el semáforo de cintura-estatura, % de grasa, IMC y cintura-cadera, con dónde partiste, dónde estás y cuánto falta para el siguiente color. Lo que retrocede se marca en rojo.
  - **Medallas:** logros que se encienden solos («−10 cm con la cinta», «4 semanas midiendo»…) y las dos próximas metas, en gris.
- Las tarjetas aparecen solo cuando hay al menos dos registros para comparar.

**Qué cambia por dentro**

- App: `src/domain/bodyProgress.ts` (cálculos), `src/features/body/BodyProgress.tsx` (tarjetas) y `src/app/(tabs)/body.tsx`. Pruebas en `tests/bodyProgress.test.ts` (142 en total).
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Se diseñó con los datos reales de Rodrigo, del 31-10 al 17-11, leídos de producción sin modificarlos. Las pruebas usan ese caso sin datos personales.
- La composición compara la primera y la última medición con caliper, con el peso más cercano (hasta 14 días). El caliper tiene error de pinza: la tarjeta lo dice, y por eso las medallas de grasa parten en 1 kg.
- Cintura-estatura y cintura-cadera se muestran con 3 decimales: con 2, 0,605 se leía «0,60» y escondía que se partió en rojo.
- Desde la 1.9.0 la cintura se mide bajo el ombligo, así que los registros anteriores al 18-11 usan otra definición y la cintura puede dar un salto.
- Vuelta atrás: publicar desde `v1.9.0`. No deja nada a medias en los teléfonos.

### 1.9.0 · 18 de noviembre de 2026

Cuatro rutinas rápidas nuevas, descanso entre series donde faltaba y una guía de medición más clara.

**Qué cambia para la persona**

- En Ejercicios hay cuatro rutinas rápidas nuevas: «Mejora tu postura», «Después de jugar pádel», «Prevenir el codo de tenista» y «Activación para el fútbol».
- En calentamiento, prehab y elongación ahora hay un respiro entre series: 30 s en los ejercicios exigentes, 20 s en los livianos y 10 s en movilidad y estiramientos. Antes se pasaba de una serie a la otra sin descanso. También aplica a las semanas ya armadas.
- Medidas con cinta: el orden es tórax, abdomen, cintura y cadera en la guía, el formulario, la tarjeta «Con cinta» y el Excel. El dibujo lleva los números de arriba hacia abajo en ese orden.
- La cintura se mide un poco más abajo del ombligo, donde va el cinturón. Antes la guía decía «la parte más estrecha del torso».
- Caliper: el pliegue del muslo sigue siendo vertical, y ahora explica que el pliegue de piel queda de arriba hacia abajo y el caliper entra de lado.

**Qué cambia por dentro**

- App: `src/domain/quickRoutines.ts`, `src/features/routines/tones.ts`, `src/app/routine/[id].tsx` y ejercicios nuevos en `src/data/exercises.extra.cooldown.ts` y `src/data/exercises.extra.warmup-prehab.ts`.
- App: `src/domain/setRest.ts` (piso de descanso por tipo de ejercicio), usado en `generator.ts`, `aiGuard.ts` y `src/app/workout/[day].tsx`. Pruebas en `tests/setRest.test.ts` (135 en total).
- App: `src/features/body/MeasurementGuide.tsx`, `src/app/body/new.tsx`, `src/app/(tabs)/body.tsx` y `src/features/account/excelExport.ts`.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- La cintura bajo el ombligo es decisión de Rodrigo (18-11), para que el dibujo vaya en orden. Las guías (ACSM, ISAK, OMS) la miden en lo más angosto, sobre el ombligo, y con esa medida se hicieron las tablas del ICC y el ICE. Como la app calcula ICC, ICE y «Abdomen − cintura» con este valor, las referencias quedan algo corridas. Los registros anteriores se tomaron con la definición antigua.
- El Excel cambió el orden de las columnas: Abdomen va antes que Cintura.
- El descanso entre series es un piso: nunca baja un descanso que ya sea mayor. La Fuerza mantiene sus mínimos por rol A/B/C.
- Vuelta atrás: publicar desde `v1.8.2`. No deja nada a medias en los teléfonos.

### 1.8.2 · 15 de noviembre de 2026

Dos cuidados más sobre la semana que arma la IA, y pruebas fijas de la IA más completas.

**Qué cambia para la persona**

- Si la última vez un ejercicio costó mucho (esfuerzo alto), la semana nueva mantiene el peso aunque la IA proponga subirlo, y lo explica: «Mantenemos el peso: la última vez el esfuerzo fue 9 de 10.».
- Si en la última semana llegaste a entrenar con dolor, o una molestia amaneció peor al día siguiente, no se ofrecen cierres HIIT ni AMRAP. Antes solo contaba el dolor marcado en una serie.

**Qué cambia por dentro**

- App: `src/domain/progression.ts` (`effortBlocksRaise`), `src/domain/aiGuard.ts` (el control de carga lo usa) y `src/domain/finisher.ts` (`recentPain` mira también el chequeo al llegar y el seguimiento del dolor). Pruebas nuevas en `tests/aiCases.test.ts` y `tests/finisherPain.test.ts` (130 en total).
- Casos fijos de la IA: de 6 a 11 (`src/aiCases/cases.ts`); el revisor separa la respuesta de la IA de la semana final que recibe la persona (`src/aiCases/review.ts`); la pantalla `/ai-cases` (solo en desarrollo) acepta `?veces=N`.
- `tools/dev-pruebas.cjs` y la entrada «dev-pruebas» de `.claude/launch.json`: servidor de desarrollo conectado a pruebas.
- Desde el 14-11 (ya activo antes de esta versión): la función de la IA guarda el modelo y los tokens de cada semana, y las consultas fallidas no cuentan para el cupo (migración `0012_ai_usage.sql`).
- Sin cambios nuevos en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Corrida en vivo en pruebas el 14-11: 11 casos × 3 = 33 de 33 sin faltas graves, tanto en la respuesta de la IA como en la semana final; notas de 8,5 a 10; las 33 con `claude-sonnet-5-5`; costo 4,34 USD.
- Los dos arreglos salieron de los casos nuevos «Esfuerzo 9 repetido» y «Dolor lumbar que se repite»: la IA lo hacía bien, pero la app no lo garantizaba si la IA se equivocaba.
- Vuelta atrás: publicar desde `v1.8.1`. No deja nada a medias en los teléfonos.

### 1.8.1 · 14 de noviembre de 2026

Arreglo del correo al crear la cuenta, y guía de instalación única para invitar a probar la app.

**Qué cambia para la persona**

- Si al escribir el correo se cuela un espacio (por ejemplo, «gmail. com»), la app lo quita sola y deja pedir el código. Antes el botón «Enviarme un código» quedaba apagado sin explicación.
- Si el correo está mal escrito, al salir del campo aparece «Revisa tu correo: debe verse como nombre@correo.com.».
- Guía de instalación en una sola página (`/instalar`), con selector iPhone / Android, lo que trae la app y un botón para compartir por WhatsApp. Las direcciones antiguas de las guías llevan a la nueva.
- Los botones «Probar KETTAI» de kettaiapp.com llevan a esa guía (antes volvían al inicio del sitio).

**Qué cambia por dentro**

- App: `src/features/account/email.ts` (limpia y valida el correo) y su uso en `BackupSetup.tsx`; pruebas en `tests/email.test.ts` (110 en total).
- `public/instalar.html` nueva; `instalar-iphone.html` e `instalar-android.html` pasan a redirigir.
- `tools/publicar/publicar.cjs` ajusta la dirección en todos los archivos de texto de `public/`, no en una lista fija.
- Sitio (`marketing/index.html`): enlace de los dos botones. Se publica aparte con `wrangler pages deploy marketing --project-name kettai --branch main`.
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- El caso lo encontró un amigo de Rodrigo en un iPad: el teclado metió un espacio dentro del correo y la validación solo quitaba los de los extremos.
- La guía nueva salió unos minutos en producción con la dirección de pruebas, porque el script solo ajustaba una lista fija de archivos. Ya está corregido; después de publicar una página nueva, buscar en ella la dirección del otro ambiente.
- Pasos de Android validados contra la ayuda oficial de Chrome, sin probarlos en un teléfono Android real.
- Vuelta atrás: publicar desde `v1.8.0`. No deja nada a medias en los teléfonos.

### 1.8.0 · 13 de noviembre de 2026

Cuerpo rediseñado: el peso va primero y se puede registrar solo, sin la cinta.

**Qué cambia para la persona**

- **Cuerpo** abre con el peso en grande, el cambio desde la vez anterior, unas barras con los últimos pesos y el IMC como una barra de colores con un marcador.
- Registrar son tres tarjetas: «Solo el peso» (fecha y peso, nada más), «Con cinta» y «Pliegues».
- Registrar solo el peso ya no deja en blanco la cintura, la cadera ni los índices: cada medida muestra su último valor, con su fecha.
- Al registrar pliegues, el peso es obligatorio. Si ese día ya se registró, se usa ese y basta con confirmarlo.

**Qué cambia por dentro**

- App: `src/app/(tabs)/body.tsx` nuevo; `src/app/body/new.tsx` suma el modo `type=weight` y el peso obligatorio en pliegues.
- Reglas en `src/domain/body.ts`: `latestBody` (lo último de cada medida), `latestRecord`, `weightSeries` y `mergeIntoDay`.
- Pruebas: 107 (se sumaron cuatro de estas reglas).
- Sin cambios en la base de datos ni en la función de la IA. El formato guardado en el teléfono es el mismo.

**Notas para quien siga el trabajo**

- Decisión de Rodrigo: el peso se registra sin obligación de medir con cinta; con pliegues el peso sí es obligatorio, porque con él se calculan los kilos de grasa y de masa magra.
- Los índices (ICC, ICE, abdomen − cintura, IMC) se calculan con lo último de cada medida, aunque venga de registros de fechas distintas. La tarjeta «Tus medidas» muestra la fecha de cada una para que eso se note.
- Guardar un dato en una fecha que ya tiene registro lo suma a ese registro (`mergeIntoDay`): no se crean dos registros del mismo día y un campo vacío no borra lo que había.
- El número gris del campo de peso («78,4») es un ejemplo de formato; a Rodrigo le hizo ruido, pero pidió dejarlo.
- Los textos nuevos no pasaron por la revisión de español neutro.
- Vuelta atrás: publicar desde `v1.7.0`. No deja nada a medias en los teléfonos.

### 1.7.0 · 13 de noviembre de 2026

Progreso y Ejercicios rediseñados, rutinas rápidas para estirar y el arreglo del borde inferior en el iPhone. Cerrada tras un recorrido automático de todas las pantallas.

**Qué cambia para la persona**

- **Progreso** responde «¿voy bien?»: una frase de resumen, las sesiones de las últimas 6 semanas en barras con fecha, la fuerza en los ejercicios principales, la etapa con la kettlebell y cómo responde el cuerpo.
- **Ejercicios** empieza con «¿Qué necesitas hoy?»: cinco rutinas rápidas (estirar todo el cuerpo, zona alta, zona baja, mucho rato sentado, rodillas rígidas) de 5 o 6 minutos, guiadas paso a paso con cuenta regresiva y sonido.
- Ejercicios suma buscador, «En tu semana», zonas del cuerpo con color y cantidad, dificultad como barra y «Lo hiciste N veces».
- En el iPhone, con la app instalada, las pantallas llegan al borde inferior: ya no se cortan los botones del temporizador.
- Una dirección que no existe muestra «Esta página no existe» en español, con un botón para volver.
- Cuando la IA no responde, el aviso ya no repite lo que dice la tarjeta de la semana.

**Qué cambia por dentro**

- App: `src/app/progress.tsx` nuevo sobre `progressSummary` (ahora entrega `weeks` y `body`); `src/app/(tabs)/exercises.tsx` nuevo; pantalla `src/app/routine/[id].tsx`; reglas en `src/domain/quickRoutines.ts` y colores en `src/features/routines/tones.ts`; `src/app/+not-found.tsx`.
- `public/index.html`: con la app instalada en iPhone, el marco pasa a `position: absolute` con el alto de `screen.height`. El temporizador se abre como pantalla normal en la web.
- Pruebas: 103 (se sumaron las de constancia, cuerpo y rutinas rápidas).
- Sin cambios en la base de datos ni en la función de la IA.

**Notas para quien siga el trabajo**

- Las rutinas rápidas son listas fijas elegidas a mano, sin IA, y **no se guardan en el historial**: no cuentan para el ciclo ni para las cargas. Una prueba exige que solo usen colchoneta y duren entre 3 y 10 minutos.
- «Rodillas rígidas» lleva aviso de que no es tratamiento. Las promesas de salud deben pasar por el experto y el abogado antes de sumar rutinas «por problema» (idea anotada, sin hacer).
- Un enlace de Expo Router con `asChild` no acepta una lista de estilos en su hijo: usar `StyleSheet.flatten`. Rompe la pantalla completa, no solo el estilo.
- Recorrido de diagnóstico: Playwright con WebKit en tamaño iPhone, sobre el servidor local arrancado con la configuración `sin-nube` de `.claude/launch.json` (una dirección de Supabase inválida deja pasar la puerta de cuentas y hace que la semana se arme con reglas, sin gastar IA). Los avisos de `react-native-svg` («Unknown event handler», «accessible») son solo del modo de desarrollo.
- Quedó sin tocar, por ser decisión de producto: el aviso «Completa toma más de tus N min» aparece aunque la sesión se pase por 1 minuto. También quedan enlaces de texto con poca altura para el dedo («Ver semana ›», «Leer cómo cuidamos tus datos»).
- Los textos nuevos no pasaron por la revisión de español neutro del Excel.
- Vuelta atrás: publicar desde `v1.6.0`. No hay cambios de datos, así que no deja nada a medias en los teléfonos.

### 1.6.0 · 13 de noviembre de 2026

Etapa de prueba cerrada: para usar la app hay que tener cuenta con correo y que el administrador la apruebe. Primera versión que pasó por pruebas antes de llegar a producción.

**Qué cambia para la persona**

- Sin cuenta con correo, la app muestra «Crea tu cuenta» y no deja entrar.
- Quien se registra ve «Tu cuenta espera aprobación». Cuando el administrador la aprueba, entra sola al volver a la app. Lo que tenía guardado en el teléfono se conserva.
- Quienes ya tenían cuenta con correo siguen entrando igual.

**Qué cambia por dentro**

- Base de datos (migración `0010`): tabla de cuentas aprobadas, ajuste `approval_required`, y el bloqueo en el servidor: sin aprobación no se puede guardar respaldo ni usar la IA.
- App: puerta de entrada (`AccessGate`) antes de las pestañas.
- Panel: lista «Pendientes de aprobar» con botón por persona, alerta en «Hoy» e interruptor «Cuentas nuevas» en los ajustes.
- Panel en dos ambientes: `kettaiapp.com/Panel` mira la base real y `pruebas.kettai.pages.dev/Panel` la de pruebas.

**Notas para quien siga el trabajo**

- Para abrir la app al público: en el panel, Ajustes → «Cuentas nuevas: entran sin aprobación». No hay que reprogramar nada.
- No hay aviso por correo cuando alguien queda en espera; el administrador se entera por la alerta del panel. Queda pendiente.
- Las cuentas anónimas antiguas ya no pueden usar la IA ni respaldar: deben crear cuenta con correo.
- El panel de pruebas se publica con `wrangler pages deploy marketing --project-name kettai --branch pruebas`; el de producción, con `--branch main`.
- Mejoras anotadas en la validación, para la próxima vuelta: avisar de la espera antes de pedir el perfil; opción «No tengo lesiones ni dolor» arriba en el paso de lesiones; corregir el aviso «elige crear respaldo» al entrar con un correo que no existe.
- Vuelta atrás: apagar el ajuste `approval_required` desde el panel deja todo como antes, sin publicar nada.

### 1.5.0 · 13 de noviembre de 2026

Quedan separados los dos ambientes: la dirección de GitHub pasa a ser pruebas, con su propia base de datos, y app.kettaiapp.com es producción.

**Qué cambia para la persona**

- En app.kettaiapp.com no cambia nada.
- La dirección de GitHub muestra arriba una franja amarilla «PRUEBAS · la app real está en app.kettaiapp.com», que al tocarla lleva a la app real. Lo que se haga ahí queda en una base aparte y no llega a la app real.

**Qué cambia por dentro**

- Supabase: proyecto nuevo `kettai-pruebas`, con las 9 migraciones, sesiones anónimas, código de 8 dígitos, correo de envío propio y la función `generate-plan`.
- App: el destino `github` usa `.env.pruebas` y `papel: pruebas`. Producción no cambia de base.
- GitHub: tarea diaria que consulta la base de pruebas para que Supabase no la pause.

**Notas para quien siga el trabajo**

- Flujo desde ahora: publicar en pruebas con `npm run deploy`, validar, y solo con el visto bueno pasar a producción con `npm run deploy:kettaiapp`.
- Las migraciones se aplican primero en pruebas y después en producción.
- La función de pruebas no tiene `ANTHROPIC_API_KEY`: ahí las semanas se arman con las reglas. Para probar la IA en pruebas, Rodrigo debe poner la clave en los secretos de ese proyecto.
- Quien tenía datos guardados solo en la dirección de GitHub los conserva en su teléfono, pero ya no se respaldan en la base real.
- El día de este cambio el conector de Supabase estuvo caído: el proyecto se creó y configuró desde el panel.
- Vuelta atrás: devolver `github` a `papel: produccion` y `claves: .env` en `ambientes.json`, y publicar.

### 1.4.0 · 13 de noviembre de 2026

Empieza la mudanza: la dirección de GitHub avisa que la app se cambia a app.kettaiapp.com.

**Qué cambia para la persona**

- En la dirección de GitHub aparece en «Hoy» el aviso «KETTAI se muda a app.kettaiapp.com», con los pasos. A quien tiene cuenta le dice cómo entrar en la nueva; a quien no, que primero cree su cuenta para no perder sus datos.
- En app.kettaiapp.com no cambia nada a la vista.

**Qué cambia por dentro**

- Solo configuración: `mudanza` encendida para el destino `github` en `ambientes.json`.
- Base de datos y función de la IA: sin cambios. Las dos direcciones siguen usando la misma base.

**Notas para quien siga el trabajo**

- La dirección de GitHub no se apaga ni cambia de base todavía: sigue funcionando completa mientras dure la mudanza.
- Para saber cuándo terminar la mudanza, mirar en el panel cuántas cuentas siguen activas sin correo: esas personas no pueden llevarse sus datos.
- Paso siguiente: crear el proyecto de Supabase de pruebas, pasar `github` a `papel: pruebas` con su archivo de claves, y dejar en el servidor de la casa la consulta diaria que lo mantiene despierto.
- Vuelta atrás: poner `mudanza` vacío y publicar en GitHub.

### 1.3.0 · 13 de noviembre de 2026

La app avisa cuando hay una versión nueva publicada.

**Qué cambia para la persona**

- Al abrir la app o volver a ella, si hay una versión más nueva aparece una franja «Hay una versión nueva · Toca para actualizar». Al tocarla, la app se recarga con lo nuevo.

**Qué cambia por dentro**

- App: compara el archivo principal con que se abrió con el publicado, al abrir y al volver a primer plano, como máximo cada 5 minutos. No se recarga sola, para no interrumpir un entrenamiento.
- Base de datos y función de la IA: sin cambios.

**Notas para quien siga el trabajo**

- El iPhone mantiene la app instalada en memoria: aunque el servidor entregue lo nuevo, la persona sigue viendo la versión con que la abrió hasta cerrarla del todo. Este aviso existe por eso.
- Quien tenga una versión anterior a esta no ve el aviso: tiene que cerrar la app del todo y abrirla una vez más.
- El entrenamiento en curso se guarda tras cada serie, así que recargar no lo pierde.
- Vuelta atrás: sin cuidado especial.

### 1.2.1 · 13 de noviembre de 2026

Arreglo: en app.kettaiapp.com la app se veía con otra letra y sin los íconos de la barra de abajo.

**Qué cambia para la persona**

- En la dirección nueva, los títulos vuelven a tener la letra de la marca y la barra de abajo muestra sus íconos. En la dirección de GitHub no cambia nada a la vista.

**Qué cambia por dentro**

- Publicación: la carpeta de fuentes `assets/node_modules` se renombra a `assets/modulos` y se ajustan las referencias, en todos los destinos.
- Base de datos y función de la IA: sin cambios.

**Notas para quien siga el trabajo**

- Cloudflare Pages no sube carpetas llamadas `node_modules`; GitHub Pages sí (con el `.gitignore` vacío). Por eso el problema solo apareció en la dirección nueva.
- En iPhone, Safari y el ícono instalado guardan la sesión por separado: hay que entrar con la cuenta desde el ícono, no desde Safari. El aviso de mudanza ya lo dice así.
- Al probar una dirección nueva, revisar que carguen las fuentes (letra de títulos e íconos), no solo que la página abra.
- Vuelta atrás: sin cuidado especial.

### 1.2.0 · 13 de noviembre de 2026

La app abre su dirección propia, app.kettaiapp.com, como futura producción. La dirección de GitHub sigue funcionando igual.

**Qué cambia para la persona**

- Nada en el uso diario. La app también se puede abrir en app.kettaiapp.com; quien entra ahí con «Ya tengo cuenta» recupera sus datos desde el respaldo.
- En el aviso de los Términos, los botones «Leer» y «Acepto» van uno bajo el otro.

**Qué cambia por dentro**

- App: destinos de publicación en `ambientes.json` y un solo comando para armar y publicar; franja «PRUEBAS» y aviso «KETTAI se muda», los dos apagados.
- Base de datos y función de la IA: sin cambios. Las dos direcciones usan la base actual.
- Cloudflare: sitio nuevo `kettai-app` para la app, aparte del de la página.

**Notas para quien siga el trabajo**

- Los datos de cada persona viven en su teléfono y por dirección: al pasar a la dirección nueva no viajan solos, vuelven desde el respaldo de la cuenta. Nada se borra en la dirección antigua.
- Al 13 de noviembre solo 2 cuentas tienen correo, y las dos son de Rodrigo. Las demás son anónimas: sin cuenta, sus datos no se pueden llevar a la dirección nueva.
- Falta: encender el aviso de mudanza en GitHub (`mudanza` en `ambientes.json`), y después crear el proyecto de Supabase de pruebas y pasar GitHub a `papel: pruebas` con su archivo de claves.
- Vuelta atrás: se puede volver a la 1.1.0 sin cuidado especial; no hay cambios de datos.

### 1.1.0 · 13 de noviembre de 2026

Primera versión con número. Cierra la etapa de construcción y deja la app lista para probarla con más orden.

**Qué cambia para la persona**

- La app pide leer y aceptar los Términos y condiciones: al registrarse y, a quien ya tenía perfil, con un aviso en «Hoy».
- En iPhone, la barra de abajo ya no corta los nombres de las pestañas y el título de arriba se ve nítido.
- La pestaña del temporizador se llama «HIIT».
- En Ejercicios, cada ficha dice «Dificultad 2 de 5» en vez de «Nivel 2».
- La guía de medición ya no trae la tabla de medidas de referencia.
- El menú del ícono de persona muestra el número de versión.

**Qué cambia por dentro**

- App: pantalla de Términos con versión aceptada y fecha guardadas en el perfil; medición anónima de hasta qué paso del registro llega cada teléfono; alto de pantalla tomado del teléfono cuando la app está instalada en iPhone.
- Base de datos: tabla `onboarding_steps` y sus dos funciones (migración `0009`). Solo agrega.
- Función de la IA: sin cambios desde la revisión de seguridad del 12 de noviembre.
- Panel: «Abandono dentro del registro» en la pestaña Método y en la hoja Embudo del Excel.
- Pruebas: 6 casos fijos para la IA, con un revisor que pone nota y las respuestas reales guardadas. 92 pruebas automáticas.

**Notas para quien siga el trabajo**

- Los Términos son un borrador sin revisar por un abogado (`src/content/terms.ts`). Al cambiar el texto hay que subir `TERMS_VERSION` para que la app vuelva a pedir la aceptación.
- La app instalada en iPhone guarda la versión anterior unos minutos: para saber qué tiene un teléfono, mirar la versión en el menú antes de diagnosticar.
- Los casos fijos de la IA se corren desde `/ai-cases`, solo en modo desarrollo, y cada caso es una consulta real. Nota de partida: 9,9 con Sonnet 5.5. Mide que la IA respete las reglas, no la calidad del entrenamiento.
- Anthropic tiene un límite de gasto mensual aparte del saldo; cuando se alcanza, la IA queda bloqueada para todos y la app arma las semanas con las reglas.
- No hay ambiente de pruebas separado: desarrollo usa la misma base que producción.
- Pendiente de decidir: los 175 textos candidatos a español neutro (`docs/Revision-espanol-neutro.xlsx`).
- Vuelta atrás: no hay una versión numerada anterior. Las publicaciones previas están en el historial de Git.

## Antes de las versiones: hitos

Entre el 27 de octubre y el 12 de noviembre de 2026 la app se publicó de forma continua, sin números.
Esto es un resumen por etapas, reconstruido del historial de Git; las fechas son aproximadas.

### 27 al 30 de octubre · Primera app que se puede usar

- **Para la persona:** arma una semana de entrenamiento con IA según su perfil, lesiones y equipamiento, en casa o en el parque; entrenamiento guiado serie a serie; registro de esfuerzo y dolor en cuatro niveles; medidas corporales; se instala en el inicio del iPhone.
- **Por dentro:** app web con Expo publicada en GitHub Pages; función `generate-plan` en Supabase que consulta a Claude; reglas propias como respaldo cuando la IA no responde.
- **Notas:** aquí nacieron los ajustes de pantalla completa y márgenes del iPhone, y la señal cada 10 segundos para que Safari no corte la espera de la IA. La marca pasó de KettleIA a KETTAI el 30 de octubre.

### 31 de octubre al 5 de noviembre · Método de entrenamiento

- **Para la persona:** pantallas «Hoy» y «Semana» separadas; sesión de Fuerza en bloques A, B y C; ciclos de 4 semanas; cierre con HIIT o AMRAP; videos en cada ejercicio; preguntas de cómo llega y cómo estuvo; «No puedo hacerlo»; descarga de sus datos en Excel.
- **Por dentro:** límite de semanas con IA por cuenta y base de los planes; cuenta con correo y código, sin contraseña; Sonnet como modelo de la IA; temporizador web con audio propio.
- **Notas:** regla de fondo desde esta etapa: manda lo que la persona dice (dolor, cansancio, ganas de más) por encima de la edad o de filtros fijos. La IA elige, pero la app revisa y corrige lo que no puede quedar a su criterio.

### 7 al 10 de noviembre · Panel, variedad y cuidado de los datos

- **Para la persona:** la app calcula cuántos ejercicios lleva cada parte según sus minutos; ejercicios ancla que se mantienen todo el ciclo y el resto rota; el entrenamiento en curso se guarda tras cada serie y se puede retomar.
- **Por dentro:** panel de control en kettaiapp.com/Panel; revisión de la capa de datos para que nada se pierda si falla la carga o el respaldo.
- **Notas:** el historial todavía se guarda como un solo bloque; pasarlo a una clave por sesión queda para antes de publicar en Android.

### 12 de noviembre · Evaluaciones, seguridad y operación

- **Para la persona:** Fuerza por zonas con 4 a 6 días; el nivel se separa en condición física y experiencia con kettlebell; avisos de errores y pantalla para enviar comentarios; recordatorios en el calendario; nueva letra y colores de la marca.
- **Por dentro:** cupo de IA con reserva y tope diario; registro de errores; copia diaria de la base en un servidor propio y segunda copia en Google Drive; panel rediseñado con Excel, ejercicios que piden atención y embudo.
- **Notas:** tres evaluadores externos (Gemini, ChatGPT y Claude) pusieron nota sobre 8 dentro del alcance definido. Quedaron abiertos el tope semanal de series y la prueba inicial de capacidad.
