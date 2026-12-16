# ATS-PR-003 · Wizard de creación de evaluaciones desde la vacante (frontend)

Estado: **aprobada por Erick (2026-11-26)**; ronda 2 (R-1 a R-3, §0) aprobada el mismo día. Odoo: tarea 2838.
Depende de: backend de PR-003 (`docs/ats-pr-003-wizard-evaluaciones.md`, commit `7c04af2` en `feature/ats-pr-003-assessment-wizard`).
Repo: `ats-frontend` (Next.js 16, next-intl, Tailwind, Vitest). Esta spec vive aquí junto a la del backend hasta que exista la rama de frontend; se copia a `ats-frontend/docs/` al crearla.

## 0. Ronda 2 · cambios tras actualizar `develop` (2026-11-26)

Al traer `develop` de `ats-frontend` entraron piezas que cambian F-1, F-7 y F-8:

| # | Cambio | Sustituye |
|---|--------|-----------|
| R-1 | (Erick) **Todo desde Pruebas.** El botón **Crear evaluación** que ya existe en el detalle de vacante (abre `PruebasEvaluationEditor` en modo `create` y crea+vincula una prueba manual) **se sustituye** por el botón **Pruebas**. La pantalla Pruebas ofrece tres acciones: **Nueva con IA** (wizard), **Crear manualmente** (abre el mismo modal del editor que hoy, sin cambios de comportamiento) y **Agregar psicométrica (IPIP)**. | F-1 |
| R-2 | El modal IPIP reutiliza `lib/api/admin-ipip-instruments.ts` (`listIpipInstruments`, `listIpipInstrumentVersions`) y los componentes de `components/pruebas/ipip/` para listar instrumentos y versiones publicadas. | F-7 |
| R-3 | `SHOW_PRUEBAS_CROSS_PORTAL_UI` y `lib/pruebas/feature.ts` **ya no existen** (las entradas a Pruebas desde RRHH están activas). El flag `SHOW_VACANCY_ASSESSMENT_WIZARD` solo oculta la acción **Nueva con IA**; el botón **Pruebas**, **Crear manualmente** e IPIP se muestran siempre. | F-8 |

| R-4 | (al implementar) La ruta `/portal-pruebas/evaluaciones/[testId]/editar` no admite `returnTo`. **Revisar y editar preguntas** abre `PruebasEvaluationEditor` en `mode="edit"` y `presentation="modal"` sobre el wizard, igual que la vacante ya lo usa para crear. Al cerrarlo, el wizard recarga el resumen de la prueba. | F-5 |

Efecto en CA: **CA-F1** pasa a "el botón **Pruebas** reemplaza a **Crear evaluación** y siempre aparece"; **CA-F2** añade "**Crear manualmente** abre el editor actual y, al guardar, la prueba aparece en la lista"; la acción **Nueva con IA** depende del flag.

### Dirección de diseño (impeccable, elegida por Erick 2026-11-26)

**"La vacante al lado"**: cabecera con migas e indicador de 5 pasos; a la izquierda la ficha "Desde la vacante" (~300 px, solo lectura: puesto, área, seniority, requisitos en chips, idioma); a la derecha la tarjeta del paso con un título en forma de pregunta y una frase guía; barra inferior fija con el estado de guardado y Atrás / Siguiente. Cada competencia precargada indica "· de los requisitos". Bajo 1280 px la ficha se pliega en un resumen colapsable. Boceto: `.impeccable/mocks/decision/assigned.html`; contrato en `.impeccable/surfaces/`.

## 1. Contexto y objetivo

El backend ya expone el wizard (borrador en servidor, validación por paso, generación con IA, publicación atómica, IPIP aparte y la pestaña Pruebas). Falta la UI para que Reclutamiento cree evaluaciones **desde la vacante, sin escribir prompts**, y pueda dejarlo a medias y retomarlo.

### Decisiones propuestas (requieren OK)

| # | Propuesta | Por qué |
|---|-----------|---------|
| F-1 | **"Pestaña" Pruebas = subruta** `/portal-rrhh/vacantes/[id]/pruebas`, con un botón **Pruebas** en las acciones del detalle de vacante, junto a **Entrevistas**. | El detalle de vacante no tiene pestañas: Entrevistas y Resultados ya son subrutas enlazadas desde botones. Meter pestañas en `page.tsx` (5 745 líneas) es más riesgo que valor. |
| F-2 | **Wizard = página propia** `/portal-rrhh/vacantes/[id]/pruebas/nueva?draft={draftId}`. Al entrar sin `draft` se crea el borrador en servidor y la URL se reemplaza con su id. | Recargar o volver más tarde con la misma URL retoma el borrador (CA "cerrar el navegador no pierde lo capturado"). |
| F-3 | **Guardado automático**: cada cambio se guarda con `PUT` tras 800 ms sin escribir, y siempre al pulsar Siguiente o Atrás. Un indicador muestra "Guardando… / Guardado / Sin conexión, reintentando". | El usuario no tiene que acordarse de guardar. |
| F-4 | **Stepper y patrones del editor existente**: el indicador de pasos, los botones Atrás/Siguiente y el pintado de errores por campo se extraen de `pruebas-evaluation-editor.tsx` a un componente compartido `StepIndicator` y se reutilizan; el resto usa `Button`, `Input`, `Modal`, `Snackbar`, `PortalPageHeader`, `searchable-select`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `AssessmentStatusBadge`, `AssessmentTypeBadge`. **Ningún componente visual nuevo** salvo `StepIndicator` (extracción, no diseño nuevo). | Regla del proyecto: reutilizar componentes del FE. |
| F-5 | **Revisión (paso 4) = editor existente**: tras generar, el wizard muestra un resumen de la prueba (preguntas por sección y competencia) y un botón **Revisar y editar preguntas** que abre el editor de Portal Pruebas de esa prueba con `returnTo` al wizard. No se duplica un editor de preguntas. | El editor ya edita preguntas, secciones y competencias contra los endpoints que usa el backend del wizard. |
| F-6 | **Generación no disponible**: mientras PR-006 no exista, Confirmar responde `generation_unavailable`. La UI muestra "La generación con IA aún no está disponible" con el borrador intacto y la opción de volver más tarde. Nunca un error genérico. | El backend responde 502 con ese código en todos los entornos hasta PR-006. |
| F-7 | **IPIP**: en la pantalla Pruebas, botón **Agregar prueba psicométrica (IPIP)** que abre un `Modal` para elegir un instrumento publicado (catálogo IPIP existente) y lo vincula. Con `ipip_unavailable` el botón se muestra deshabilitado con el motivo. | D-4 del backend: IPIP es una prueba aparte, sin IA. |
| F-8 | **Flag**: la entrada desde la vacante (botón Pruebas) se muestra con un flag nuevo `SHOW_VACANCY_ASSESSMENT_WIZARD`, independiente de `SHOW_PRUEBAS_CROSS_PORTAL_UI`. Arranca en `false` en producción y `true` en desarrollo y test. | La IA no estará disponible hasta PR-006; no conviene mostrarla en prod antes. |
| F-9 | **ShortText en el FE**: la toma del candidato renderiza `short_text` como un campo de texto de una línea (máx. 200); el editor de preguntas permite crear `ShortText` con una lista de respuestas aceptadas; el seguimiento muestra el veredicto. | El backend ya lo soporta (CA-15); sin esto, una pregunta generada no se podría responder ni editar. |
| F-11 | **Toda la UI se hace con `impeccable`** de principio a fin: dirección y maqueta de cada pantalla (Pruebas de la vacante, los 5 pasos del wizard, modal IPIP, ShortText en toma y editor) **antes** de escribir componentes; construcción guiada por esa dirección; y crítica y pulido final. Siempre sobre los componentes existentes del FE (F-4). | Regla de Erick: la UI del ATS siempre pasa por `impeccable`, no solo como revisión final. |
| F-10 | **i18n**: textos nuevos en `messages/es.json` y `en.json`; `de`, `fr`, `it` reciben las claves en inglés hasta traducirse (mismo trato que otras pantallas). | Convención actual del repo. |

## 2. Alcance

**Dentro**
- Botón **Pruebas** en el detalle de vacante (detrás de F-8).
- Pantalla Pruebas de la vacante: lista de pruebas (todas las de la vacante, de cualquier origen), borradores del wizard, acciones Continuar / Descartar / Ver, botón **Nueva evaluación con IA** y **Agregar prueba psicométrica (IPIP)**.
- Wizard de 5 pasos con guardado automático y retomado.
- Cliente API `lib/api/recruiter-assessment-wizard.ts` con los 10 endpoints.
- ShortText en toma, editor de preguntas y seguimiento (F-9).
- Tests Vitest de cliente, lógica y componentes; un e2e Playwright del camino feliz con el backend local.
- Diseño, construcción y pulido de todas las pantallas con `impeccable` (F-11).

**Fuera**
- Generación real con IA (PR-006) y resumen de costo/tiempo (PR-007).
- Asignación automática (PR-036): el paso 5 solo guarda la preferencia.
- Usar plantillas (Biblioteca, 2843).
- Rediseño del detalle de vacante o del editor de Portal Pruebas.

## 3. Pasos del wizard

| Paso | Contenido | Validación al pulsar Siguiente |
|------|-----------|-------------------------------|
| 1 · Contexto | Nombre (precargado "Puesto — Mes Año"), puesto, área, seniority (Junior / Intermedio / Senior), idioma, requisitos (texto de la vacante, editable), ficha técnica (opcional) | `POST steps/1/complete` |
| 2 · Configuración | Competencias con pesos y total en vivo ("Suman 100 %"), tipos de pregunta (casillas), cantidad, dificultad, % teoría/práctica (deslizador), duración, intentos, vigencia en días, nota mínima, orden aleatorio, instrucciones adicionales. Valores predeterminados de CA-5 del backend. | `POST steps/2/complete` |
| 3 · Resumen y generación | Resumen legible de los pasos 1 y 2 con enlaces "Editar" a cada paso; botón **Generar evaluación**. Mientras genera: estado de carga sin bloquear la navegación del portal. | `POST confirm` |
| 4 · Revisión y publicación | Resumen de la prueba generada; **Revisar y editar preguntas** (F-5); casilla **Guardar también como plantilla** con título; botón **Aprobar y publicar**. | `POST publish` |
| 5 · Aplicación | **Enviar ahora a candidatos de la etapa de pruebas** (usa el flujo de asignación existente) o **Activar asignación automática** (se guarda; aviso "disponible próximamente"). | — |

Los errores del backend (`stepErrors` y `errors[].field`) se pintan junto al campo que los causa, con el mapeo `context.*` → paso 1 y `configuration.*` → paso 2.

## 4. Criterios de aceptación

**CA-F1 · Entrada desde la vacante**
Dado un reclutador en el detalle de una vacante con el flag activo, cuando pulsa **Pruebas**, entonces llega a `/portal-rrhh/vacantes/[id]/pruebas`. Con el flag apagado el botón no aparece.

**CA-F2 · Pantalla Pruebas**
Dada una vacante con pruebas de varios orígenes y borradores, cuando se abre la pantalla Pruebas, entonces se listan las pruebas con nombre, tipo, origen, estado y si están vinculadas, y los borradores `InProgress` y `Confirmed` (excluyendo `Published` y `Discarded`) con su paso actual: los `InProgress` con **Continuar** y **Descartar**; los `Confirmed` muestran **Paso 4 de 5** y **Continuar**, sin **Descartar**. Sin pruebas ni borradores se muestra un estado vacío con **Nueva evaluación con IA**.

**CA-F3 · Precarga editable**
Dado un wizard nuevo, entonces el paso 1 muestra el nombre, puesto, área, requisitos e idioma de la vacante, todos editables, y el paso 2 los valores predeterminados.

**CA-F4 · Sin prompts**
En ningún paso existe un campo para escribir instrucciones a la IA; "Instrucciones adicionales" son para el candidato y así se rotula.

**CA-F5 · Validación antes de avanzar**
Dado un paso con campos inválidos, cuando se pulsa **Siguiente**, entonces el paso no cambia, cada campo inválido muestra su mensaje y el foco va al primero. El total de pesos se muestra en vivo y en error si no suma 100.

**CA-F6 · No se pierde lo capturado**
Dado un wizard con datos escritos, cuando se recarga la página o se cierra y se vuelve a abrir la misma URL (o se pulsa **Continuar** en la pantalla Pruebas), entonces aparecen los mismos datos en el mismo paso. Un cambio se guarda en servidor a más tardar 800 ms después de dejar de escribir o al cambiar de paso.

**CA-F7 · Generación**
Dado el paso 3 completo, cuando se pulsa **Generar evaluación**, entonces se muestra el progreso y, al terminar bien, se pasa al paso 4 con la prueba generada. Con `generation_unavailable` o `generation_failed` se muestra un mensaje claro, el borrador sigue intacto y se puede reintentar.

**CA-F8 · Publicación, vista previa rápida y edición por pregunta**
Al entrar al paso 4 («Revisa y publica»), se carga automáticamente el detalle de la prueba generada y se muestra una **vista previa rápida** inline con cada pregunta (enunciado, tipo, competencia y opciones/respuestas). Cada pregunta ofrece **Editar manualmente** (abre el editor existente y al cerrar recarga la vista previa) y **Regenerar con IA** (reemplaza únicamente esa pregunta en la vista previa, con estado de carga en esa tarjeta y aviso claro ante `generation_unavailable` / `generation_failed`). La acción primaria del paso es **Aprobar y publicar** (con o sin **Guardar también como plantilla** como opción secundaria); al publicar, se muestra confirmación, se pasa al paso 5 y la prueba aparece publicada y vinculada en la pantalla Pruebas. Si el backend rechaza la publicación, se muestra el motivo y un enlace para corregirlo en el editor.

**CA-F9 · IPIP**
Dada la pantalla Pruebas, cuando se elige un instrumento IPIP y se confirma, entonces aparece en la lista como prueba psicométrica vinculada. Con `ipip_unavailable` el botón está deshabilitado con su motivo; con `ipip_already_linked` se muestra el aviso.

**CA-F10 · ShortText**
Dada una prueba con una pregunta `ShortText`: el candidato la responde en un campo de una línea con contador de 200 caracteres; el reclutador puede crearla y editarla con una lista de respuestas aceptadas (al menos una); el seguimiento muestra la respuesta, las aceptadas y el veredicto.

**CA-F11 · Claridad**
Cada pantalla nueva se diseña con `impeccable` (dirección aprobada por Erick antes de construir) y su revisión final de `impeccable` no deja hallazgos de severidad alta; un reclutador puede completar el camino feliz (vacante → evaluación publicada) sin texto de ayuda externo: cada paso tiene título, una frase que explica qué se decide y un botón principal inequívoco.

**CA-F12 · Accesibilidad y responsivo**
Todos los controles son alcanzables con teclado, los errores se anuncian (`aria-live`), y el wizard funciona sin scroll horizontal a 375 px.

## 5. Contratos que consume

Los 10 endpoints de `docs/ats-pr-003-wizard-evaluaciones.md` §4, más el catálogo IPIP existente para listar instrumentos publicados y `assign-bulk` para "Enviar ahora". Nuevo tipo de pregunta `ShortText` (`short_text` en la toma).

## 6. Archivos previstos

- `lib/api/recruiter-assessment-wizard.ts` — cliente y tipos.
- `lib/pruebas/assessment-wizard.ts` — mapeo de errores a pasos, defaults, resumen.
- `components/pruebas/shared/step-indicator.tsx` — extraído del editor (F-4).
- `components/pruebas/wizard/*` — pasos del wizard.
- `app/portal-rrhh/vacantes/[id]/pruebas/page.tsx` y `.../pruebas/nueva/page.tsx`.
- Cambios: detalle de vacante (botón), toma del candidato, editor de preguntas y seguimiento (ShortText), `messages/*.json`, `lib/pruebas/feature.ts`.

## 7. Casos borde

| Caso | Resultado | CA |
|------|-----------|----|
| Dos pestañas del navegador con el mismo borrador | Gana el último guardado; al volver el foco a una pestaña se recarga el borrador | CA-F6 |
| Falla la red al guardar | Indicador "Sin conexión, reintentando"; reintenta al recuperar conexión; no se pierde lo escrito en pantalla | CA-F6 |
| Abrir un borrador ya confirmado | Se abre directamente en el paso 4 | CA-F6, CA-F8 |
| Abrir un borrador publicado | Se abre en el paso 5 | CA-F8 |
| Abrir un borrador de otra empresa o descartado | Estado de error "Este borrador no existe" con vuelta a Pruebas | CA-F2 |
| Vacante cerrada | La pantalla Pruebas se muestra en solo lectura, sin botones de crear | CA-F2 |

## 8. Implicaciones y riesgos

- **Backend no mergeado**: el FE apunta a endpoints que solo existen en `feature/ats-pr-003-assessment-wizard`. Para desarrollar y probar e2e se levanta ese backend local.
- **Sin IA real**: hasta PR-006 el camino feliz e2e no puede llegar a la publicación con el backend real. El e2e de publicación usa la respuesta interceptada de Playwright; se documenta.
- **Editor de Portal Pruebas (F-5)**: necesita aceptar `returnTo` hacia el wizard; hoy ya maneja `returnTo` para RRHH en otras pantallas, hay que verificarlo.
- **`page.tsx` del detalle de vacante**: solo se añade un botón; no se refactoriza.

## 9. Matriz CA → tests

Archivos en `tests/unit/`: `assessment-wizard-api.test.ts` (API), `assessment-wizard-logic.test.ts` (lógica), `assessment-wizard-screen.test.tsx` (wizard), `vacancy-pruebas-screen.test.tsx` (pantalla Pruebas), `recruiter-vacancy-create-evaluation.test.tsx` (detalle de vacante, migrado por R-1), `short-text-question.test.tsx` (ShortText).

| CA | Tests |
|----|-------|
| CA-F1 | `CAF1_ShowsPruebasLinkToTheVacancyTestsScreen`, `R1_CreateEvaluationButtonIsReplacedByPruebas` |
| CA-F2 | `CAF2_ListsTestsOfEveryOriginAndDraftsWithActions`, `CAF2_ConfirmedDraftShowsStep4WithoutDiscard`, `CAF2_DiscardAsksAndRemovesDraft`, `CAF2_EmptyStateOffersNewAiEvaluation`, `CAF2_DiscardsDraft`, `CAF2_ReadsVacancyTab`, `R3_AiActionHiddenWhenFlagOff_ManualAndIpipStayVisible`, `R1_CreateManuallyOpensTheExistingEditor`, `R1_ManualCreateAnnouncesLinkedAndRefreshes`, `R1_ManualCreateWithoutLinkKeepsDraftNotice` |
| CA-F3 | `CAF3_NewWizardCreatesDraftAndShowsVacancyDataEditable`, `CAF3_SuggestsCompetenciesFromVacancyRequirementsSummingTo100` |
| CA-F4 | `CAF4_HasNoPromptFieldAndInstructionsAreForTheCandidate` |
| CA-F5 | `CAF5_NextIsBlocked_WhenStepIsInvalid`, `CAF5_ShowsLocalizedFieldErrorInSpanish`, `CAF5_WeightTotalIsShownLiveAndFlaggedWhenNot100`, `CAF5_CompletesStepAndExposesFieldErrors`, `CAF5_MapsBackendFieldErrorsToTheirStep`, `CAF5_WeightTotalIsLiveAndToleratesRounding` |
| CA-F6 | `CAF6_ChangesAreSavedToServerAfter800ms`, `CAF6_ResumesDraftOnTheStepItWasLeftAt`, `CAF6_OpensDraftOnTheStepItWasLeftAt`, `CAF6_HasFiveSteps`, `CAF6_CreatesDraftForVacancyAndNormalizesIt`, `CAF6_SavesWholeConfigWithPut`, `CAF6_ReadsDraftById` |
| CA-F7 | `CAF7_GenerationUnavailableKeepsDraftAndExplainsIt`, `CAF7_ConfirmReturnsTestAndGenerationErrorsAreRecognized` |
| CA-F8 | `CAF8_PublishWithTemplateMovesToApplication`, `CAF8_PublishSendsTemplateChoice` |
| CA-F9 | `CAF9_LinksIpipInstrumentAndRefreshesList`, `CAF9_IpipUnavailableExplainsAndDisablesTheAction`, `CAF9_AlreadyLinkedInstrumentIsReported`, `CAF9_LinksIpipAndRecognizesItsErrors` |
| CA-F10 | `CAF10_NormalizesShortTextWithAcceptedAnswers`, `CAF10_SerializesAcceptedAnswersAsCorrectOptions`, `CAF10_RequiresAtLeastOneAcceptedAnswer`, `CAF10_TechnicalEvaluationsAcceptShortText`, `CAF10_RecruiterEditsAcceptedAnswers`, `CAF10_CandidateAnswersInSingleLineWithCounterAndNeverSeesAnswers` |
| CA-F11 | Revisión `impeccable` (detector sin hallazgos; revisión visual pendiente, ver §10) |
| CA-F12 | `CAF12_ErrorsAreAnnouncedPolitely`, `CAF5_NextIsBlocked_WhenStepIsInvalid` (foco y `aria-invalid`) |

## 10. Pendiente

- **Revisión visual con impeccable (CA-F11, F-11)**: capturas a 1440 y 375 px de la pantalla Pruebas y del wizard, revisión final y `DESIGN.md`. Requiere levantar el frontend contra el backend de PR-003 con sesión de reclutador.
- **e2e Playwright** del camino feliz (§2): pendiente de lo mismo.
