# T2851 — Interfaz de resolución de evaluaciones

> Estado: **aprobada** por Erick el 2026-12-01 ("Adelante") e **implementada** (matriz §11). Sin push.
> v2 (2026-12-01): alcance recortado y decisiones P1–P4 de Erick; correcciones de la revisión EGM verificadas contra el código.
> Odoo: project.task 2851 · proyecto 26-00021 ATS · hito PTP 04 "Aplicación al candidato" · prioridad 3 · 16 h. Backlog v2: **ATS-PR-013**.
> Ramas: `feature/t2851-take-ui` en frontend (sale de `feature/t2849-candidate-access`) y en backend (sale de `develop`).
> Los criterios se citan como **T2851-CA-n** para no confundirlos con los de T2849. Tests: `T2851_CAn_...`.

## 1. Contexto y objetivo

Odoo pide la pantalla donde el candidato responde la prueba (técnica, de personalidad o mixta): presentación con
instrucciones y duración; todos los tipos de pregunta; progreso y tiempo restante visibles; confirmación antes
de enviar y pantalla final. PR-013 añade progreso por sección y aviso al salir con respuestas sin guardar.

**Casi todo eso ya existe** en las dos rutas de toma. Esta tarea cierra los huecos que quedan y deja el resto
cubierto por una matriz de regresión.

| Ruta | FE | API |
|---|---|---|
| Por enlace | `components/candidato/assessments/public-assessment-take.tsx`, `lib/api/public-assessment-take.ts` | `AssessmentsTakeController` `/api/assessments/take/{token}`: GET, start, `PUT answers/{versionQuestionId}`, submit |
| Portal | `components/candidato/assessments/candidate-assessment-take.tsx`, `lib/api/candidate-assessments.ts` | `CandidateAssessmentPortalController` (payload, sesión, guardado en lote) y `CandidateAssessmentTakeController` (start, `PUT {assignmentId}/answers/{versionQuestionId}` en `:40`, submit) |

Las dos usan `components/pruebas/candidate/candidate-question-form.tsx` para pintar las preguntas.

## 2. Mapa requisito → existente → hueco

| # | Requisito | Qué hay hoy | Hueco |
|---|---|---|---|
| R1 | Presentación | Ambas: título, instrucciones, duración, fecha límite y nº de preguntas (enlace: `public-assessment-take.tsx:253`; portal: tarjeta "Preguntas"). | No muestra secciones. Sin mensaje para 0 preguntas. |
| R2 | Opción única / múltiple | Radios y checkboxes nativos. | Ninguno (regresión). |
| R3 | Verdadero/falso | Enlace: llega como opción única con sus opciones. Portal: `ToCandidateQuestion` no envía opciones para TF; el FE pinta "Verdadero/Falso" de i18n y escribe un `bool`. | **Contrato del portal** (T2851-CA-3). |
| R4 | Escala Likert (IPIP) | Portal: solo `scaleMin/scaleMax`; el FE ignora ambos y pinta 1..5 de constantes, sin etiquetas. `ResolveLikertScale` calcula min/max sobre las opciones sin ordenarlas. Enlace: Likert como opción única, lista vertical. | **Componente común y contrato del portal** (T2851-CA-1, CA-2). |
| R5 | Respuesta corta | `input` con contador; límite `SHORT_TEXT_MAX` (`lib/pruebas/question-editor.ts`) = `ShortTextAnswer.MaxLength` del BE. | Ninguno; se queda la constante (decisión P4). |
| R6 | Abierta | `textarea`. BE limita a `MaxOpenTextLength = 4000` (`AssessmentTakeService.cs:21`). | Ninguno funcional (regresión). |
| R7 | Progreso | "Pregunta X de N" + barra de posición. | **Por sección** (T2851-CA-4). |
| R8 | Tiempo restante | Reloj del servidor en ambas (T2849). Portal: `aria-live` que lee cada segundo. Enlace: umbrales `60_000` y `5 * 60_000` sueltos en `timerTone` (`:425`). | **Anuncio único por umbral y umbrales con nombre** (T2851-CA-9). |
| R9 | Navegación | Anterior/Siguiente lineal. Siguiente **exige** respuesta. Al retomar: el enlace salta a la primera sin responder; el portal **no** (`candidate-assessment-take.tsx:284-287` vuelve al índice actual). | Avanzar sin responder (T2851-CA-5). Portal: retomar en la primera sin responder (T2851-CA-5). |
| R10 | Guardar respuesta | Enlace: PUT por pregunta al pulsar Siguiente. Portal: guardado en lote al pulsar Siguiente. | No perder lo escrito si falla (T2851-CA-8). |
| R11 | Confirmación | Portal: `ConfirmDialog`. Enlace: fase `confirm`. | No dice cuántas faltan (T2851-CA-5). |
| R12 | Psicométricas completas | `PsychometricAssessmentScoringStrategy` promedia solo lo respondido (`:76`): ítems en blanco alteran la dimensión. | **BE rechaza el envío incompleto** (T2851-CA-6). |
| R13 | Aviso al salir | No existe (`beforeunload` no aparece en el repo). | T2851-CA-7. |
| R14 | Accesibilidad | Controles nativos, `min-h-11`, anillo de foco. | Errores sin `aria-describedby`, foco no se mueve al cambiar de pregunta, sin verificar a 375 px (T2851-CA-9, CA-10). |
| R15 | Pantalla final, enviada no modificable, cierre por tiempo | Existen en ambas (BE rechaza escritura tras envío). | Ninguno (regresión, T2851-CA-11). |
| R16 | Respuestas asociadas a su intento | Una fila por (sesión, pregunta). | Ninguno (regresión). |

## 3. Alcance

1. Escala Likert común a las dos rutas, con las etiquetas de sus opciones, y contrato del portal que la permita.
2. Verdadero/falso del portal con opciones y valor explícito.
3. Secciones en la bienvenida y progreso por sección.
4. Avanzar sin responder; confirmación con cuántas quedan; en psicométricas el BE rechaza el envío incompleto.
5. Aviso al salir con cambios no confirmados por el servidor; no perder lo escrito si falla un guardado.
6. Accesibilidad básica: anuncio único por umbral de tiempo, `aria-describedby` en errores, foco al cambiar de pregunta, 375 px.
7. Regresión del envío y de los estados de cierre.

Diseño con la skill impeccable sobre el mundo de DESIGN.md (ver §5b), reutilizando `CandidateQuestionForm`,
`ConfirmDialog`, `EmptyState`, `Button` y las clases `take-*` de T2849.

## 4. Fuera de alcance

- **Unificar las dos pantallas de toma** en un solo componente: tarea técnica aparte. Aquí cada cambio se hace en las dos.
- **Índice de preguntas con salto directo**: tarea aparte. La navegación sigue Anterior/Siguiente (P1).
- **Reintentos, backoff, error de red con "Reintentar", autoguardado, indicador Guardado/Guardando, recuperación**: 2853.
- Consentimiento (PR-020), antifraude, correo (PR-012), temporizador por sección.
- Aplicar `ShuffleQuestions` en la toma.
- Mostrar puntaje al candidato. Tipo `Numeric` (el BE no lo envía al candidato).

## 5. Criterios de aceptación

**T2851-CA-1 — Escala Likert común.** Dada una pregunta Likert (p. ej. un ítem IPIP), en cualquiera de las dos rutas,
cuando se muestra, entonces aparece una escala con un punto por opción, en el orden `SortOrder` de las opciones,
con la etiqueta de cada opción como nombre accesible y las etiquetas de los dos extremos visibles; la etiqueta de la
opción elegida se ve completa. Las flechas izquierda/derecha cambian la elección. Ningún valor de la escala sale de
una constante del FE (se elimina el uso de `LIKERT_SCALE_MIN/MAX` en la toma). Por debajo de **640 px** de ancho
(breakpoint `sm` de Tailwind) la escala se muestra como lista vertical con la etiqueta de cada opción.
Lo que se escribe no cambia: enlace `{ "optionId" }`; portal, el `scaleValue` de la opción elegida.

**T2851-CA-2 — Contrato Likert del portal.** Dada una versión con una pregunta Likert de 7 opciones cuyos `Value`
no son 1..7 (p. ej. 0..6, o desordenados por `SortOrder`), cuando el portal devuelve la toma, entonces `options`
trae las 7 opciones ordenadas por `SortOrder`, cada una con `id`, `label` y `scaleValue` calculado con la misma regla
que `FindLikertOption` (`Value` si es número; si no, `SortOrder + 1`), `scaleMin/scaleMax` son el mínimo y máximo de
esos `scaleValue`, y guardar el `scaleValue` de una opción guarda esa opción. Para un ítem **inverso**, `scaleValue` es
la escala de presentación (igual que un ítem directo); la inversión solo se aplica al puntuar. Lo mismo en el enlace:
las opciones de un ítem inverso llegan en el mismo orden y con las mismas etiquetas que las de uno directo.

**T2851-CA-3 — Verdadero/falso del portal.** Dada una pregunta TrueFalse, cuando el portal devuelve la toma,
entonces `options` trae sus dos opciones con `id`, `label` (la etiqueta guardada) y `wireValue` (`true`/`false`); el FE
pinta esas etiquetas y escribe el `wireValue` de la elegida. Una respuesta guardada se rehidrata en la opción correcta.

**T2851-CA-4 — Secciones y progreso por sección.** Dada una prueba con más de una sección, cuando el candidato
abre la bienvenida, entonces ve la lista de secciones con su número de preguntas; y cuando responde, ve el título de
la sección actual, "Pregunta X de N" dentro de la sección y "Respondidas R de T" de toda la prueba. Dada una prueba
con una sola sección, no se muestra ningún nombre de sección. Los conteos los hace el FE a partir de `sectionKey` /
`sectionTitle` de cada pregunta, excluyendo las que el BE no envía (`Numeric`). Una pregunta sin sección resoluble
cae en la sección por defecto de la versión (`AssessmentSection.IsDefault`, título "General").
Dada una prueba publicada sin preguntas visibles para el candidato, la bienvenida muestra
`taking.noQuestions` ("Esta prueba no tiene preguntas disponibles. Avisa a quien te la envió.") y no ofrece Empezar.

**T2851-CA-5 — Avanzar sin responder y confirmación.** Dada una pregunta sin responder, cuando el candidato pulsa
Siguiente, entonces avanza sin error. Cuando pulsa Finalizar, la confirmación dice cuántas preguntas quedan sin
responder ("Te faltan 3 de 20 preguntas") o que están todas, y pide confirmar. Al retomar un intento (en las dos
rutas), entra en la primera pregunta sin responder. "Respondida" = respuesta confirmada por el servidor.

**T2851-CA-6 — Psicométricas completas.** Dado un intento de una prueba psicométrica (sus preguntas puntúan con
`PsychometricAssessmentScoringStrategy`) con al menos un ítem sin respuesta confirmada, cuando se pide el envío por
enlace o por portal, entonces el BE responde **422** con código **`unanswered_required`**, no cierra el intento, y el FE
muestra `taking.unansweredRequired` ("Responde todas las preguntas para enviar esta prueba.") y lleva a la primera sin
responder. El cierre automático por tiempo **no** se bloquea: envía lo que haya. Las técnicas no cambian.

**T2851-CA-7 — Aviso al salir.** Dado que hay en pantalla una respuesta cambiada que el servidor aún no confirmó
(no se ha enviado, o su PUT sigue en curso o falló), cuando el candidato cierra o recarga la pestaña, entonces el
navegador muestra su aviso de salida. Si todo está confirmado, o la prueba ya se envió o cerró, no aparece.

**T2851-CA-8 — No perder lo escrito.** Dado que el guardado de una respuesta falla por un error que no cierra el
intento, cuando el candidato ve el error, entonces lo que escribió o eligió sigue en pantalla, sigue en la misma
pregunta y puede volver a pulsar Siguiente. (Reintento automático y mensaje de red: 2853.)

**T2851-CA-9 — Accesibilidad del tiempo y los errores.** Dado un intento con límite de tiempo, cuando se cruza cada
umbral de aviso, entonces una región `aria-live="polite"` lo anuncia **una sola vez** ("Quedan 5 minutos") y el
temporizador visible no se anuncia cada segundo. Los umbrales son constantes con nombre del FE
(`TAKE_TIMER_WARNING_MS`, `TAKE_TIMER_URGENT_MS`, mismos valores de hoy) usadas por las dos rutas. Dado un error
de "respuesta obligatoria" o de guardado, se anuncia con `role="alert"` y el control lo referencia con `aria-describedby`.
Al cambiar de pregunta, el foco pasa al enunciado de la nueva.

**T2851-CA-10 — 375 px.** Dada la toma a 375 px de ancho (y a 320 px), cuando se recorre bienvenida → preguntas de
cada tipo → confirmación → final, en las dos rutas, entonces no hay scroll horizontal y todo control mide al menos 44 px.

**T2851-CA-11 — Regresión de envío y cierre.** Dado el envío:
- doble clic en Confirmar → **un solo** POST de submit (botón en carga y deshabilitado);
- el tiempo se agota con la confirmación abierta → se cierra el diálogo y se muestra el estado de tiempo agotado;
- intento ya enviado o cerrado → abrirlo muestra su estado y un PUT es rechazado (`not_writable` / `session_closed`) sin modificar nada;
- envío aceptado → pantalla final sin puntaje y sin forma de volver a las preguntas.

### Matriz de regresión (comportamiento existente, sin CA propio)

| Comportamiento | Test que lo cubre |
|---|---|
| Opción única, múltiple, texto corto y abierto se ven y guardan | FE existente `public-assessment-take.test.tsx` › "comienza, guarda la respuesta y envía"; nuevo `candidate-question-form.test.tsx` por tipo |
| Nunca se envían claves, puntos ni respuestas aceptadas | BE existente `CandidateAssessmentWireCodecTests`; !66 `AssessmentTakeServiceTests` (ShortText/OpenText sin opciones, `Value` vacío, Numeric omitido) |
| Respuestas asociadas a su intento; retomar con el mismo enlace | BE `AssessmentTakeServiceTests`, `CandidateAssessmentPortalIntegrationTests.T2849` CA-8; FE `CA4_ResumesWithSameLink_RestoresSavedAnswers` |
| Reloj del servidor | FE `CA10_LinkTimer_…`, `CA6_PortalTimer_…` (T2849) |

## 6. Contratos

Base: `develop` + **!64** (T2849, `serverNowUtc`/`remainingSeconds`) + **!66** (`fix/take-link-hide-answer-keys`): la toma por
enlace ya no envía opciones de ShortText/OpenText, omite Numeric y deja `Value` vacío. Todo lo de abajo es sobre esa base.

### Toma por enlace (`AssessmentTakeQuestionDto`) — CAMBIO aditivo
- `sectionKey: string`, `sectionTitle: string` (nuevos).
- Opciones de Likert y TrueFalse: sin cambio (ya llegan con `optionId`, `label`, `sortOrder`; `value` vacío por !66).

### Portal (`CandidateAssessmentQuestionDto`, `CandidateAssessmentOptionDto`) — CAMBIO aditivo
- Pregunta: `sectionKey`, `sectionTitle` (nuevos).
- Opción: `scaleValue: number?` (solo Likert), `wireValue: bool?` (solo TrueFalse) (nuevos).
- `options` se rellena también para Likert y TrueFalse (hoy `null`).
- `scaleMin/scaleMax` se mantienen, calculados sobre las opciones ordenadas.
- Escritura: sin cambio (Likert = número de escala; TrueFalse = `bool`).

### Envío (enlace `POST take/{token}/submit` y portal `POST .../sessions/{id}/submit` y `CandidateAssessmentTakeController` submit) — CAMBIO de contrato
- Nuevo error **422 `unanswered_required`** para pruebas psicométricas incompletas (T2851-CA-6), con el formato de error actual de cada ruta (`{ code, message }` + `X-Error-Code` en el portal). El FE añade el código a `PublicTakeErrorCode` y a los códigos del portal.
- El cierre automático por tiempo (T2790) no pasa por esta validación.

Sin endpoints nuevos. XML `<summary>` y `[ProducesResponseType(422)]` en lo nuevo.

**Fuera del contrato (decisión P4):** `shortTextMaxLength` y umbrales del temporizador se quedan en constantes del FE.

## 7. Modelo de datos

Sin migración. Se proyecta `AssessmentVersionQuestion.Section` (`Key`, `Title`). Para la forma de sección se reutiliza
la de `AssessmentCandidatePreviewSectionDto` (`AssessmentReviewDtos.cs:104`) y la agrupación de
`components/pruebas/evaluations/pruebas-evaluation-candidate-preview.tsx`. Que la prueba es psicométrica se decide
con la misma regla que elige `PsychometricAssessmentScoringStrategy` en `AssessmentScoringService` (sin columna nueva).

## 8. Flujo

```
Bienvenida (secciones, 0 preguntas: CA-4) ─Empezar/Continuar─▶ primera sin responder (CA-5)
   Pregunta i ─Siguiente/Anterior (guarda; si falla, se queda: CA-8)─▶ Pregunta i±1   [foco al enunciado: CA-9]
   ─Finalizar─▶ Confirmación "te faltan N" (CA-5) ─Confirmar (un POST: CA-11)─▶
        ├─ 422 unanswered_required (psicométrica: CA-6) ─▶ primera sin responder
        └─ 200 ─▶ Pantalla final (CA-11)
Siempre: umbral de tiempo → un anuncio (CA-9); tiempo agotado → estado (CA-11); salir con cambios no confirmados → aviso (CA-7)
```

## 9. Casos borde

| Caso | CA |
|---|---|
| Likert de 7 opciones, `Value` 0..6 o no numérico | CA-1, CA-2 |
| Opciones Likert guardadas en desorden de `SortOrder` | CA-2 |
| Etiquetas Likert largas a 375 px | CA-1, CA-10 |
| Ítem IPIP inverso | CA-2 |
| Respuesta TF guardada antes del cambio de contrato | CA-3 |
| Pregunta sin sección resoluble | CA-4 |
| Prueba de una sola sección | CA-4 |
| 0 preguntas visibles | CA-4 |
| **Opción múltiple: desmarcar todas.** El BE rechaza `optionIds: []`. El FE no envía PUT; si había una respuesta confirmada, la pregunta sigue contando como respondida con ese valor y, al salir de la pregunta, se restaura la selección confirmada con el aviso `taking.multipleClearNotSaved` ("Tu última respuesta guardada se mantiene."). Sin respuesta confirmada, cuenta como sin responder. | CA-5 |
| Psicométrica incompleta y el tiempo se agota | CA-6 (se envía lo que haya) |
| PUT en curso al cerrar la pestaña | CA-7 |
| Guardado falla con `time_up` / `session_closed` | CA-11 (estado de cierre, no CA-8) |
| Doble clic en Confirmar | CA-11 |
| Tiempo agotado con la confirmación abierta | CA-11 |
| Prueba enviada en otra pestaña | CA-11 |

## 10. Implicaciones y riesgos

- **Dependencias sin mergear:** BE **!64** y FE **!30** (T2849), BE **!66** (claves ocultas en el enlace). La rama BE de esta tarea toca `AssessmentTakeDtos.cs`, `CandidateAssessmentPortalDtos.cs`, `AssessmentTakeService.cs` y `CandidateAssessmentWireCodec.cs`, los mismos que !64/!66: mergear ambos antes de empezar el BE.
- **2853:** CA-7 y CA-8 son la base; 2853 añade autoguardado, reintentos, indicador y el error de red con "Reintentar". Un único punto de "guardar respuesta" por ruta para que 2853 lo envuelva.
- **`unanswered_required`** es un cambio de contrato visible: cualquier cliente que envíe una psicométrica incompleta recibirá 422. Hoy solo hay estos dos FE.
- **Test existente que cambia:** `public-assessment-take.test.tsx` › "exige responder antes de avanzar" contradice la decisión P2; se reescribe como `T2851_CA5_…`. Lo manda la spec.
- **Shuffle:** si algún día se aplica `ShuffleQuestions`, el orden debe ser estable por sesión (guardado en la sesión), o el progreso por sección y "primera sin responder" se rompen.
- Hacer los cambios en las dos pantallas duplica trabajo hasta la tarea de unificación; el componente Likert y el cálculo de progreso se escriben una sola vez y los usan ambas.

## 5b. Lo que dejó T2849 en la rama FE (base de partida)

- Página por enlace pulida (T2849 CA-11): esqueleto, metadatos con icono, transición de paso con dirección, check final, reduced-motion (`app/globals.css`, bloque "Toma pública de pruebas").
- Reloj del servidor en ambas rutas; errores del portal por código.
- El portal no recibió ese pulido; la unificación queda en su tarea aparte.

## 5c. Brief de diseño (impeccable `shape` + taste)

Modo **Operate** sobre el mundo establecido de DESIGN.md (verde; `--vo-purple*` es alias del verde). Se extiende, no se rediseña. De taste solo aplica lo de UI de producto: 44 px, nada fuera de pantalla a 320 px, respuesta al pulsar, todo quieto con reduced-motion.

1. **Jerarquía:** cabecera fija (marca · sección · temporizador) → progreso (sección y respondidas) → enunciado como título de la pregunta (sin tarjeta dentro de tarjeta) → controles → acciones (Anterior · Siguiente/Finalizar), fijas abajo en móvil.
2. **Likert:** fila de puntos con etiquetas de extremos alineadas a cada punta y la elegida completa debajo; relleno verde en la elegida, sin rojo/verde de "bueno/malo". Lista vertical bajo 640 px.
3. **Confirmación:** `ConfirmDialog` con "Te faltan N de T" o "Respondiste todas"; sin tiempo ni puntaje.
4. **Tiempo:** el temporizador no cambia de lugar ni tamaño; cambia de tono en los umbrales y la región `aria-live` aparte anuncia una vez.
5. **Movimiento:** se reutiliza `take-step-*`/`take-enter`; el foco va al enunciado al terminar la transición. Nada nuevo animado salvo el cambio de relleno del Likert.
6. **No se toca:** textos aprobados en T2849, colores y tipografía de DESIGN.md, contratos de escritura.

## 11. Matriz CA → tests

Resultado al cerrar la implementación (2026-12-01). Capa: **BE-U** `tests/MatchEngine.UnitTests`, **FE** Vitest `tests/unit`.
Todos los tests nuevos se escribieron antes del código y fallaron por la razón esperada (falta de campo, de opción o de comportamiento);
los marcados *(caracteriza)* pasaron desde el inicio porque fijan un comportamiento que ya existía y que la spec exige mantener.

| CA | Tests | Estado |
|---|---|---|
| CA-1 | FE `candidate-question-form.test.tsx` › `T2851_CA1_Likert_RendersOnePointPerOption_InSortOrder_WithLabelsAsNames`, `T2851_CA1_Likert_WritesOptionValue_AndShowsChosenLabel`, `T2851_CA1_Likert_ArrowKeysChangeSelection`, `T2851_CA1_Likert_UsesPayloadScale_NotFrontendConstants`. FE `public-assessment-take-t2851.test.tsx` › `T2851_CA1_LinkLikert_UsesScaleComponent_WritesOptionId`. FE `candidate-assessment-take-t2851.test.tsx` › `T2851_CA1_PortalLikert_WritesScaleValue` | ✅ verde. Vista vertical < 640 px: solo CSS (`sm:`), **no verificada en navegador** |
| CA-2 | BE-U `CandidateAssessmentWireCodecTests` › `T2851_CA2_Likert7Options_NonSequentialValues_ExposesOrderedScaleValues`, `T2851_CA2_ScaleMinMax_FromOrderedOptions`, `T2851_CA2_ReverseItem_SameScaleAsDirect`. BE-U `AssessmentTakeServiceTests` › `T2851_CA2_LinkReverseItem_SameOptionsOrderAndLabels` *(caracteriza)* | ✅ verde |
| CA-3 | BE-U `CandidateAssessmentWireCodecTests` › `T2851_CA3_TrueFalse_ExposesOptionsWithLabelAndWireValue`, `T2851_CA3_TrueFalse_SavedAnswer_RehydratesToOption` *(caracteriza)*. FE `candidate-question-form.test.tsx` y `candidate-assessment-take-t2851.test.tsx` › `T2851_CA3_PortalTrueFalse_ShowsStoredLabels_WritesWireValue` | ✅ verde |
| CA-4 | BE-U `AssessmentTakeServiceTests` › `T2851_CA4_Questions_CarrySectionKeyAndTitle`, `T2851_CA4_QuestionWithoutSection_FallsBackToDefault`. BE-U `CandidateAssessmentPortalServiceTests` › `T2851_CA4_PortalQuestions_CarrySectionKeyAndTitle_DefaultWhenUnresolved`. FE (enlace y portal) › `T2851_CA4_Welcome_ListsSections_WithCounts`, `T2851_CA4_Taking_ShowsSectionProgressAndAnsweredTotal`, `T2851_CA4_NoQuestions_ShowsMessage_WithoutStart`; FE enlace › `T2851_CA4_SingleSection_HidesSectionName` | ✅ verde |
| CA-5 | FE (enlace y portal) › `T2851_CA5_Next_AdvancesWithoutAnswer`, `T2851_CA5_Confirm_ShowsUnansweredCount`; FE portal › `T2851_CA5_PortalResume_OpensFirstUnanswered`; FE enlace › `T2851_CA5_MultipleClearAll_KeepsConfirmedAnswer`. Se eliminó "exige responder antes de avanzar" (contradice P2) | ✅ verde |
| CA-6 | BE-U `AssessmentTakeServiceTests` › `T2851_CA6_PsychometricSubmit_WithUnanswered_ReturnsUnansweredRequired_SessionStaysOpen`, `T2851_CA6_PsychometricSubmit_AllAnswered_Succeeds` *(caracteriza)*, `T2851_CA6_TechnicalSubmit_WithUnanswered_Succeeds` *(caracteriza)*, `T2851_CA6_TimeUpAutoClose_Psychometric_NotBlocked` *(caracteriza)*. BE-U `CandidateAssessmentPortalServiceTests` › `T2851_CA6_PortalSubmit_PsychometricIncomplete_ReturnsUnansweredRequired`. FE (enlace y portal) › `T2851_CA6_UnansweredRequired_ShowsMessage_GoesToFirstUnanswered` | ✅ verde. El 422 de los tres controllers **no tiene test de controller** (solo servicio): ver riesgos |
| CA-7 | FE enlace › `T2851_CA7_BeforeUnload_Prevented_WhenChangeNotConfirmed`, `T2851_CA7_BeforeUnload_Prevented_WhilePutInFlight`, `T2851_CA7_BeforeUnload_NotPrevented_WhenAllConfirmed_OrSubmitted`; FE portal › `T2851_CA7_BeforeUnload_Prevented_WhenChangeNotConfirmed` | ✅ verde |
| CA-8 | FE (enlace y portal) › `T2851_CA8_SaveFails_KeepsValue_StaysOnQuestion_CanRetryNext` *(caracteriza en las dos)* | ✅ verde |
| CA-9 | FE (enlace y portal) › `T2851_CA9_TimerThreshold_AnnouncedOnce_NotLiveEverySecond`, `T2851_CA9_QuestionChange_MovesFocusToPrompt`; FE enlace y formulario › `T2851_CA9_Error_LinkedByAriaDescribedBy` | ✅ verde |
| CA-10 | E2E 375 / 320 px | ⚠️ **no ejecutado**: no hay Playwright configurado para estas rutas sin backend. Pendiente de verificación manual o E2E aparte |
| CA-11 | FE (enlace y portal) › `T2851_CA11_DoubleClickConfirm_SingleSubmit`, `T2851_CA11_TimeUpWithConfirmOpen_ShowsTimeUp`, `T2851_CA11_Done_NoScore_NoWayBack`. Existentes: `public-assessment-take.test.tsx` › "muestra tiempo agotado si el backend lo indica al guardar"; BE `AssessmentTakeServiceTests` › `SaveAnswer_AfterSubmit_ReturnsValidation` | ✅ verde |
