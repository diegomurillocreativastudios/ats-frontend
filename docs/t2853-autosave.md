# T2853 · Autoguardado y recuperación de intentos

> Estado: **aprobada por Erick (2026-12-02)**, v2, con D-10 y D-11 aceptadas.
> v2 incorpora la revisión EGM (diseño, preparación, exactitud contra el código, comprensión y alcance).
> Rama: `feature/t2853-autosave` (frontend), cortada desde `feature/t2851-take-ui` (MR !32, sin mergear). Se rebasea sobre `develop` cuando entre !32.

## 1. Contexto y objetivo

- **Odoo:** tarea 2853 "Autoguardado y recuperación de intentos" · hito PTP 04 (Aplicación al candidato) · 6 h.
- **Backlog v2:** ATS-PR-015 (Frontend + Backend, prioridad Media). Depende de ATS-PR-013 = T2851 (interfaz de toma).
- **Problema:** si se cae la conexión o se cierra el navegador, el candidato no debe perder respuestas ni reiniciar la prueba.

**Las dos rutas de toma** (ambas ya existen):
- **Enlace:** el candidato abre `/assessments/take/{token}` sin cuenta. Pantalla `components/candidato/assessments/public-assessment-take.tsx`. Guarda **una pregunta por petición**: `PUT api/assessments/take/{token}/answers/{versionQuestionId}`.
- **Portal:** el candidato con cuenta entra por `/portal-candidato/evaluaciones`. Pantalla `components/candidato/assessments/candidate-assessment-take.tsx`. Guarda **en lote**: `PUT api/candidate/assessments/sessions/{sessionId}/answers`.

### Requisitos frente a lo que hay

| # | Requisito (Odoo / ATS-PR-015) | Estado tras T2851 | Hueco |
|---|---|---|---|
| R1 | Guardado automático mientras responde; "al cambiar de pregunta y cada N segundos" | Solo guarda al pulsar Anterior/Siguiente/Finalizar y solo si cambió (`leaveCurrent`). | Guardar al cambiar la respuesta y, mientras se sigue escribiendo, como mucho cada N s. |
| R2 | Indicador Guardado / Guardando / Sin conexión | No existe. | Indicador accesible. |
| R3 | Reintentos con backoff; PUT idempotente | Sin reintentos. Si un guardado falla, el candidato queda bloqueado en la pregunta (`public-assessment-take.tsx:196`, `candidate-assessment-take.tsx:329`). | Cola de pendientes con reintentos y "Reintentar". |
| R4 | Al volver, cargar las respuestas guardadas y el tiempo restante real | **Ya existe:** respuestas confirmadas, salto a la primera sin responder (`firstUnansweredIndex`) y reloj del servidor. | Solo regresión. |
| R5 | No hay respuestas duplicadas | **Ya existe:** índice único `(SessionId, AssessmentVersionQuestionId)` (`AppDbContext.cs:2274`) y *upsert* (`AssessmentTakeService.cs:485-507`, `CandidateAssessmentPortalService.cs:156-234`). | En el frontend, nunca dos guardados a la vez (ver riesgo §9). |
| R6 | Una reconexión no reinicia la prueba | **Ya existe:** `start` es idempotente y el plazo vive en el servidor. | Solo regresión. |

## 2. Alcance

**Dentro**
- Un hook compartido `useAutosave` usado por las dos pantallas.
- Guardado tras una pausa al responder, con un tope de espera mientras se escribe sin parar, y al cambiar de pregunta.
- Una sola petición de guardado en curso por pantalla; cola de pendientes con reintentos y backoff.
- Indicador de estado con "Reintentar".
- El candidato puede navegar aunque haya pendientes.
- El envío final y el fin de tiempo vacían la cola antes.
- El aviso al salir (T2851) cuenta también los pendientes.

**Fuera**
- Cambios de backend o de contrato. **Sin migración.**
- Guardar respuestas en el navegador (`localStorage`/`sessionStorage`) — D-10.
- Sincronizar dos pestañas abiertas a la vez.
- Unificar las dos pantallas (tarea técnica aparte, decidido en T2851).

## 3. Decisiones

| # | Decisión | Motivo |
|---|---|---|
| D-1 | **Sin cambios de backend.** | El backend ya cumple R5 y R6 (regla del equipo: evitar migraciones en los ~5 ambientes). |
| D-2 | **Hook `useAutosave` por pregunta con versión local.** Cada cambio guarda `{id, value, seq}`; `seq` sube en cada cambio de esa pregunta. Al confirmar, una pregunta sale de pendientes **solo si su `seq` no cambió** durante la petición; si cambió, sigue pendiente con el valor nuevo. | Evita confirmar un valor viejo y pisar uno nuevo con la respuesta de una petición atrasada. |
| D-3 | **Una sola petición de guardado en curso por pantalla.** Lo que cambie mientras tanto va en la siguiente. Los reintentos envían siempre el valor más reciente. | Cubre las carreras del lote del portal y del enlace sin bloqueos por pregunta. |
| D-4 | **Cómo se guarda cada ruta.** El hook entrega a `save` la lista de pendientes `{id, value}[]`. Enlace: un PUT por pregunta, en serie, y `save` devuelve los IDs confirmados. Portal: un único lote **solo con los pendientes** al mismo `PUT sessions/{id}/answers` (sin cambio de contrato); se mantiene el lote y no el PUT por pregunta que también existe (`CandidateAssessmentTakeController.cs:40`) para no tocar el flujo de T2851. | El hook es igual para las dos; la ruta decide cómo envía. |
| D-5 | **Cuándo se guarda:** tras `AUTOSAVE_DEBOUNCE_MS = 1500` sin cambios; mientras se escribe sin parar, como mucho cada `AUTOSAVE_MAX_WAIT_MS = 10000` (es el "cada N segundos" del ticket); y en `flush()`. **Sin intervalo aparte.** | El tope de espera cumple el requisito sin un temporizador más ni peticiones de más. |
| D-6 | **Qué se reintenta, por HTTP status, no por código:** sin status (red/aborto/timeout), 408, 429 y 5xx → reintentar. Cualquier otro 4xx → error de negocio. El código solo elige qué mostrar (tabla §5.3). | Los códigos difieren entre rutas y el enlace devuelve plazo vencido como `400` sin código. |
| D-7 | **Backoff:** 1, 2, 4, 8, 16 s y luego 30 s indefinidamente, sin jitter. Con 429, se espera `err.retryAfter` (`lib/api.ts:244`) si viene. Éxito, `retry()` o evento `online` reinician la secuencia en 1 s. Mientras `navigator.onLine === false` no se intenta. | Determinista y testeable; respeta el límite de peticiones del enlace. |
| D-8 | **Timeout por petición:** `AUTOSAVE_REQUEST_TIMEOUT_MS = 10000` con `AbortController` dentro de `save`. | Hoy `apiClient` no tiene timeout (`lib/api.ts:211`); sin esto una red colgada deja `flush()` sin terminar. |
| D-9 | **429 en el enlace deja de cerrar la prueba durante el guardado.** Hoy `rate_limited` está en `CLOSING_CODES` (`public-assessment-take.tsx:67`) y manda al candidato a la pantalla de cierre. En el autoguardado se trata como reintentable. | Con autoguardado un 429 puntual es normal y no debe terminar la prueba. |
| D-10 | **Sin borrador en el navegador.** No se guardan respuestas en `localStorage` ni `sessionStorage`. Lo no confirmado se protege con el aviso al salir. | ATS-PR-015 exige recuperar lo confirmado por el servidor; no dejar respuestas en equipos compartidos. (Era P-1; aprobada.) |
| D-11 | **Texto:** se autoguarda con la misma pausa de 1,5 s y el tope de 10 s, no en cada tecla. Se compara normalizado (`trim`) para que solo espacios no cuente como cambio. (Era P-2; aprobada.) | Menos peticiones y sin pendientes fantasma. |
| D-12 | **Constantes** en `lib/candidato/autosave-config.ts`, junto a las del temporizador de T2851 (`lib/candidato/take-progress.ts`). | Mismo lugar que las constantes de la toma. |

## 4. Criterios de aceptación

**T2853-CA-1 — Guardado al responder.** Dado un candidato en una pregunta, cuando deja una respuesta completa (`isCandidateSafeAnswerComplete`) y pasan 1,5 s sin cambios, entonces se guarda esa pregunta una vez, sin pulsar Siguiente, y el indicador pasa a "Guardando" y luego a "Guardado". Si la respuesta vuelve a ser igual a la confirmada (`sameAnswer`), sale de pendientes sin petición.

**T2853-CA-2 — Tope de espera al escribir.** Dado un candidato que escribe sin pausas de 1,5 s, cuando pasan 10 s desde el primer cambio sin guardar, entonces se guarda aunque siga escribiendo.

**T2853-CA-3 — Navegar no bloquea.** Dado un cambio sin confirmar, cuando pulsa Anterior o Siguiente, entonces se intenta guardar de inmediato y el candidato **cambia de pregunta aunque el guardado falle por red**; la pregunta queda pendiente. (Cambia T2851: `leaveCurrent` ya no devuelve `false` por un fallo de red.)

**T2853-CA-4 — Una petición a la vez y siempre el último valor.** Dado un guardado en curso, cuando cambian respuestas, entonces no se lanza otro guardado en paralelo; al terminar se envían los cambios nuevos. Si una pregunta cambió durante la petición, su respuesta del servidor no la marca como confirmada (D-2).

**T2853-CA-5 — Portal envía solo lo pendiente.** Dado el portal, cuando se autoguarda, entonces el lote contiene solo las preguntas pendientes.

**T2853-CA-6 — Reintentos.** Dado un fallo sin status, 408, 429 o 5xx, cuando ocurre, entonces se reintenta con 1, 2, 4, 8, 16 s y luego cada 30 s; con 429 se espera `Retry-After` si viene. El indicador muestra "No se pudo guardar · Reintentar" y "Reintentar" intenta de inmediato y reinicia la secuencia.

**T2853-CA-7 — Sin conexión.** Dado `navigator.onLine === false` (al montar o durante la prueba) o un fallo de red, cuando ocurre, entonces el indicador muestra "Sin conexión" (si hay algo pendiente: "Sin conexión. Guardaremos tus respuestas al volver la conexión") y no se hacen peticiones; al llegar el evento `online` se reintenta de inmediato.

**T2853-CA-8 — Errores que no se reintentan.** Dado un 4xx al guardar (salvo 408/429), cuando llega, entonces no se reintenta y la pantalla actúa según §5.3: los códigos de cierre llevan a su pantalla de cierre existente; una respuesta rechazada (`answer_invalid`, `question_invalid` en enlace; `validation` en portal) vuelve esa pregunta a su valor confirmado, sale de pendientes y muestra un aviso, y el resto de pendientes se sigue guardando (en el portal, el lote se reenvía sin esa pregunta).

**T2853-CA-9 — Envío con pendientes.** Dado que el candidato confirma el envío, entonces primero se hace `flush()` (§5.2) con los controles deshabilitados; si queda algo sin confirmar, **no se envía** y se muestra "Hay respuestas sin guardar. Revisa tu conexión e inténtalo de nuevo." con "Reintentar". Durante el envío no se aceptan cambios.

**T2853-CA-10 — Fin de tiempo con pendientes.** Dado que quedan pendientes, cuando faltan `AUTOSAVE_DEADLINE_FLUSH_MS = 5000` para el fin según el reloj del servidor, entonces se hace `flush()`; al llegar a 0 la pantalla pasa a "tiempo agotado" como hoy. Lo que no se haya confirmado se pierde, porque el servidor cierra el intento con lo guardado (`CandidateAssessmentPortalService.cs:184-189`, `AssessmentTakeService.cs:470-475`).

**T2853-CA-11 — Aviso al salir.** Dado `pendingCount > 0` o un guardado en curso, cuando intenta cerrar o recargar, entonces aparece el aviso del navegador. Se reutiliza `useBeforeUnloadGuard` (`take-shared.tsx:109`) cambiando su condición en las dos pantallas a `pendingCount > 0 || status === "saving"`.

**T2853-CA-12 — Indicador accesible.** El indicador va en la cabecera de la toma junto al temporizador, en las dos rutas. Una región `aria-live="polite"` separada solo cambia su texto en estas transiciones: a "Sin conexión", a "No se pudo guardar" y de vuelta a "Guardado" tras un error; los guardados normales no se anuncian. Patrón de `TimerAnnouncer` (`take-shared.tsx:95-106`).

**T2853-CA-13 — Recuperación (regresión).** Dado un intento con respuestas confirmadas, cuando recarga o vuelve por enlace o portal, entonces ve lo confirmado, entra en la primera sin responder y el tiempo es el del servidor, sin reiniciarse.

## 5. Contratos

### 5.1 Backend

**Sin cambios.** Endpoints de §1.

### 5.2 `useAutosave` (frontend, nuevo)

Archivo `components/candidato/assessments/use-autosave.ts`; lógica pura (backoff, clasificación) en `lib/candidato/autosave.ts`.

```ts
type AutosaveStatus = "idle" | "saving" | "saved" | "offline" | "error"
type Pending = { id: string; value: unknown }

useAutosave({
  save: (pending: Pending[], signal: AbortSignal) => Promise<string[]>, // devuelve IDs confirmados
  onBusinessError: (err: unknown, pending: Pending[]) => "close" | { reject: string[] },
  enabled: boolean, // false fuera de la fase de toma o durante el envío
}) => {
  status: AutosaveStatus,
  pendingCount: number,          // incluye las preguntas de la petición en curso
  markChanged(id: string, value: unknown, confirmedValue: unknown): void,
  flush(): Promise<boolean>,
  retry(): void,
}
```

- `markChanged` lo llama la pantalla en cada cambio, solo con respuestas completas; con una respuesta igual a la confirmada, quita la pregunta de pendientes.
- `flush()` cancela la pausa y el backoff, espera la petición en curso, hace **un único intento inmediato** de todo lo pendiente y resuelve `true` solo si `pendingCount === 0`. Sin conexión resuelve `false` sin petición. Tiene un tope de `AUTOSAVE_FLUSH_TIMEOUT_MS = 12000`.
- Al desmontar se cancelan temporizadores y la petición en curso.

**Estados:**

| Estado | Cuándo | Indicador |
|---|---|---|
| `idle` | No hubo cambios desde la carga | Nada |
| `saving` | Petición en curso | "Guardando…" |
| `saved` | Sin pendientes tras al menos un guardado | "Guardado" |
| `offline` | `navigator.onLine === false` o último fallo de red (prioridad sobre `error`) | "Sin conexión" |
| `error` | Último intento falló con error reintentable y hay pendientes | "No se pudo guardar · Reintentar" |

### 5.3 Clasificación de errores por ruta

Decide por status (D-6). El código elige qué hace la pantalla con `onBusinessError`.

| Ruta | Código (status) | Acción |
|---|---|---|
| Enlace | sin status, 408, 429 (`rate_limited`), 5xx | Reintentar (D-9) |
| Enlace | `answer_invalid`, `question_invalid` (400) | Rechazar esa pregunta (CA-8) |
| Enlace | `400` sin código (plazo vencido / sin sesión abierta), `time_up`, `not_writable`, `assessment_expired`, `assessment_completed`, `assessment_cancelled`, `link_invalid`, `vacancy_closed`, `assessment_unavailable`, `candidate_inactive`, `forbidden`, `conflict` | Cerrar con la pantalla existente (`closeWith`) |
| Portal | sin status, 408, 5xx | Reintentar |
| Portal | `validation` (400) | Rechazar las preguntas del lote que el servidor no acepta (CA-8) |
| Portal | `time_up`, `session_closed`, `expired`, `cancelled`, `completed`, `application_closed`, `not_found` | Gate existente (`setGate`) |
| Portal | 401 / 403 | Gate de sesión caducada existente; los pendientes se pierden |

### 5.4 i18n

Claves nuevas en `messages/{es,en,de,fr,it}.json`, en el espacio compartido `AssessmentTake.autosave.*`: `saving`, `saved`, `offline`, `offlinePending`, `error`, `retry`, `submitBlocked`, `answerRejected`.

## 6. Modelo de datos

Sin cambios. Sin migración.

## 7. Flujo

1. Cambio → `markChanged` → pausa de 1,5 s (tope 10 s) → `save`.
2. Anterior / Siguiente → `flush()` → se navega siempre.
3. Fallo reintentable → backoff (o `Retry-After`); sin conexión → espera al evento `online`.
4. 4xx → §5.3: cerrar o rechazar la pregunta.
5. Faltan 5 s → `flush()`; a 0 → tiempo agotado.
6. Confirmar envío → controles deshabilitados → `flush()` → si `true`, `submit`; si no, aviso y "Reintentar".

## 8. Casos borde

| Caso | CA |
|---|---|
| Cambiar la misma respuesta varias veces seguidas: un guardado con el último valor | CA-1, CA-4 |
| Volver a la respuesta confirmada: sale de pendientes sin petición | CA-1 |
| Opción múltiple vaciada: no es completa, no se guarda; se mantiene la reversión de T2851 al salir | CA-1 |
| Respuesta de una petición atrasada mientras la pregunta cambió | CA-4 |
| Respuesta rechazada por el servidor | CA-8 |
| El servidor guardó pero la respuesta no llegó: el reintento repite el PUT (idempotente) | CA-6 |
| 429 por el límite del enlace | CA-6, D-9 |
| Sesión del portal caducada a mitad de prueba | CA-8 (§5.3) |
| Se agota el tiempo con pendientes | CA-10 |
| Desmontar la pantalla con pendientes: se cancelan temporizadores | §5.2 |
| Dos pestañas a la vez | Fuera (§2) |

## 9. Implicaciones y riesgos

- **Depende de !32** (T2851 frontend), sin mergear: si cambia antes, rebasear.
- **Límite de peticiones del enlace:** 120 por minuto por IP, ventana fija (`PublicPortalRateLimitOptions.cs:22`, aplicado en `engine/Program.cs:290-295`), con `Retry-After` de 60 s al rechazar. Peor caso por candidato con D-5: una petición cada 1,5 s de pausa, unas 40 por minuto escribiendo y pausando sin parar; por debajo del límite. **Riesgo:** varios candidatos detrás de la misma IP (oficina, aula) comparten el cupo; D-7 y D-9 lo absorben con reintentos. El portal no tiene límite.
- **Choque del índice único:** en el enlace, dos PUT simultáneos de la primera respuesta de una pregunta pueden dar 500, porque el *upsert* es leer-y-luego-insertar sin capturar `DbUpdateException` (`AssessmentTakeService.cs:485-507`). D-3 lo evita en una pestaña; con dos pestañas el 500 se reintenta y la segunda vez es una actualización. No se cambia el backend.
- **Lo no confirmado se pierde** si se cierra el navegador sin conexión (D-10) o se agota el tiempo (CA-10).
- **2855** (abiertas con IA) no se afecta.

## 10. Matriz CA → tests

Vitest + Testing Library en `tests/unit/`. Temporizadores falsos con `vi.useFakeTimers()` y `vi.advanceTimersByTimeAsync` (la pausa se encadena con promesas); `afterEach(() => vi.useRealTimers())`. Conexión con `vi.spyOn(navigator, "onLine", "get")` y `window.dispatchEvent(new Event("online"))`. Red con mocks de `savePublicTakeAnswer` y `saveMyAssessmentSessionAnswers`.

| CA | Test(s) | Archivo | Resultado |
|---|---|---|---|
| CA-1 | `CA1_SavesAfterDebounce_Once`, `CA1_RevertingToConfirmedRemovesPending` | `use-autosave.test.ts` | ✅ |
| CA-2 | `CA2_SavesByMaxWaitWhileTyping` | `use-autosave.test.ts` | ✅ |
| CA-3 | `CA3_NavigatesEvenWhenSaveFailsByNetwork` | `public-assessment-take-t2853.test.tsx`, `candidate-assessment-take-t2853.test.tsx` | ✅ |
| CA-4 | `CA4_OneRequestInFlight_SendsLatestValue`, `CA4_StaleResponseDoesNotConfirmChangedQuestion` | `use-autosave.test.ts` | ✅ |
| CA-5 | `CA5_PortalBatchContainsOnlyPending` | `candidate-assessment-take-t2853.test.tsx` | ✅ |
| CA-6 | `CA6_BackoffSequenceThen30s`, `CA6_RespectsRetryAfterOn429`, `CA6_RetryResetsBackoff`; `CA6_ErrorShowsRetryButton` | `use-autosave.test.ts`; `autosave-indicator.test.tsx` | ✅ |
| CA-7 | `CA7_OfflineOnMountAndDuringTake_RetriesOnOnline`, `CA7_NetworkFailureShowsOffline`; `CA7_OfflineWithoutPendingShowsPlainOffline` | `use-autosave.test.ts`; `autosave-indicator.test.tsx` | ✅ |
| CA-8 | `CA8_BusinessErrorIsNotRetried`, `CA8_RejectedAnswerIsDroppedAndOthersContinue`; `CA8_ClosingCodeClosesWithoutRetry`, `CA8_RejectedAnswerRevertsAndOthersContinue` | `use-autosave.test.ts`; las dos `*-t2853.test.tsx` | ✅ |
| CA-9 | `CA9_FlushReturnsFalseWhilePending`, `CA9_FlushReturnsTrueWhenAllConfirmed`; `CA9_SubmitBlockedWhenFlushLeavesPending`, `CA9_SubmitsWhenEverythingIsConfirmed` (enlace) | `use-autosave.test.ts`; las dos `*-t2853.test.tsx` | ✅ |
| CA-10 | `CA10_FlushesBeforeDeadline` | las dos `*-t2853.test.tsx` | ✅ |
| CA-11 | `CA11_BeforeUnloadActiveWhilePending` | las dos `*-t2853.test.tsx` | ✅ |
| CA-12 | `CA12_AnnouncesOnlyStateTransitions` | `autosave-indicator.test.tsx` | ✅ |
| CA-13 | `CA13_ReloadRestoresConfirmedAndServerTime` + tests de recuperación existentes de T2851/T2849 | las dos `*-t2853.test.tsx` | ✅ |
| — | Desborde a 375/320 px del indicador | Verificación con navegador real (Playwright móvil) en los estados Guardado, Sin conexión y Error: sin desborde, dentro de la cabecera, controles ≥ 44 px | ✅ |

**Notas de implementación**

- *CA-9 "sin cambios durante el envío":* no hace falta un test aparte. El envío ocurre en la pantalla de confirmación (enlace) o en el diálogo de confirmación (portal), donde no hay preguntas editables, y el autoguardado solo está activo en la fase de toma (`enabled: phase === "taking"`).
- *D-8 timeout:* `apiClient.put` no acepta `AbortSignal`, así que el tope de 10 s se aplica en el hook con una carrera contra un temporizador (`withTimeout`). Un timeout se trata como fallo de red y se reintenta, que es lo que pide la spec.
- *Tests de T2851 actualizados* porque T2853 cambia ese comportamiento a propósito:
  - `T2851_CA8_SaveFails_…` (enlace y portal) pasa a `…_NavigatesAndKeepsPending_T2853CA3`: un fallo de guardado ya no bloquea (CA-3).
  - `T2851_CA9_TimerThreshold_…` (enlace y portal): cuenta la región `aria-live` del temporizador sin la del autoguardado (CA-12 añade la suya).
  - `T2851_CA9_Error_LinkedByAriaDescribedBy` (enlace): el error de pregunta se provoca con un rechazo (`answer_invalid`), porque un 500 ahora se reintenta sin error en la pregunta.
