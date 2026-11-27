# ATS-PR-004 · Indicaciones para la generación y total real (frontend)

Estado: **aprobada por Erick (2026-11-26)**, dirección de diseño incluida.
Odoo: tarea **2840**. Spec de backend: `ats-backend/docs/ats-pr-004-prompt-builder.md` (implementada en `feature/ats-pr-004-prompt-builder`).
Depende de: wizard de PR-003 (`docs/ats-pr-003-wizard-frontend.md`, en `develop`).
Se hace en paralelo con PR-005 (duración), que también toca `assessment-wizard-screen.tsx`: líneas distintas.

## 1. Contexto y objetivo

El backend de PR-004 añadió `configuration.generationNotes` (texto libre opcional para la IA, máx. 1000), exige al menos una pregunta por competencia en el paso 2 y puede crear la prueba con **menos preguntas** que las pedidas cuando algunas no pasan los controles de calidad. El wizard no muestra nada de esto: el reclutador no puede orientar la generación, se entera del mínimo de preguntas solo al pulsar Siguiente y no sabe por qué la prueba trae menos preguntas.

## 2. Decisiones

| # | Decisión |
|---|---|
| F-1 | **UI con impeccable** (Operate, refinamiento del mundo RRHH existente; sin iconos ni colores "de IA"). Se reutilizan `TextAreaField`, `NumberField` y los estilos del paso; no hay componentes nuevos. |
| F-2 | El campo se llama **"Indicaciones para generar las preguntas (opcional)"**, no "Notas para la IA": lo entiende un reclutador sin formación técnica. Va visible en el flujo principal, después de "Teoría y práctica". |
| F-3 | "Instrucciones para el candidato" sigue dentro de **Más opciones**; el resumen de esa sección dice "instrucciones para el candidato" para que no se confundan. |
| F-4 | El mínimo de preguntas se valida **también en el cliente** (mismo mensaje que el backend, en español), para avisar mientras se escribe. El backend sigue mandando. |
| F-5 | El aviso de generación parcial se calcula en el cliente: preguntas de la versión borrador frente a `configuration.questionCount` del borrador. Sin campos nuevos en la API. |

## 3. Alcance

**Dentro:** campo de indicaciones (lectura, edición, guardado, contador, error del backend), texto de Más opciones, validación de mínimo de preguntas, aviso de generación parcial en el paso Revisa y publica, textos es/en.

**Fuera:** duración estimada y su tabla (PR-005), generación en segundo plano (2841), pantalla de resumen con sugerencias (2842).

## 4. Criterios de aceptación

**CA-F1 · Se pueden escribir indicaciones para la generación**
Dado el paso 2, cuando el reclutador escribe en "Indicaciones para generar las preguntas", entonces el texto se guarda en `configuration.generationNotes` (y vacío se guarda como `null`), se muestra un contador "n / 1000" y el campo no deja escribir más de 1000 caracteres.

**CA-F2 · Indicaciones e instrucciones no se confunden**
Dado el paso 2, entonces el campo de indicaciones está visible sin abrir Más opciones, su ayuda dice que el candidato no lo ve, y el resumen de Más opciones nombra "instrucciones para el candidato". Al recargar un borrador, ambos textos vuelven cada uno a su campo.

**CA-F3 · Error del backend en las indicaciones**
Dado que el backend devuelve un error de campo `configuration.generationNotes`, entonces el mensaje aparece debajo del campo de indicaciones.

**CA-F4 · Al menos una pregunta por competencia**
Dado un paso 2 con n competencias y una cantidad de preguntas menor que n, entonces el campo de cantidad muestra "Pon al menos n: una por competencia." y Siguiente no avanza; con n o más, el aviso desaparece.

**CA-F5 · Total real tras una generación parcial**
Dado el paso Revisa y publica con k preguntas generadas y una cantidad pedida N > k, entonces se muestra el aviso "Se generaron k de N preguntas…" con el paso siguiente ("Revisar y editar preguntas"), y el conteo de la lista muestra k. Si k = N, no hay aviso.

**CA-F6 · Claridad**
Dado un reclutador sin formación técnica, entonces cada texto nuevo dice qué hace el campo y quién lo ve, sin la palabra "prompt" ni jerga de IA, y pasa la revisión de impeccable (`critique`/`polish`) sin hallazgos materiales.

## 5. Contratos

Sin endpoints nuevos. `WizardConfig.configuration` gana `generationNotes: string | null` (lectura y escritura en `PUT assessment-wizard/drafts/{id}`). Errores de campo nuevos del backend: `configuration.generationNotes`, y un mensaje nuevo para `configuration.questionCount`.

## 6. Casos borde

| Caso | Comportamiento | CA |
|---|---|---|
| Indicaciones solo con espacios | Se guardan tal cual; el backend las ignora al generar. | CA-F1 |
| Borrador antiguo sin `generationNotes` | El campo aparece vacío. | CA-F2 |
| Cantidad vacía | Se mantiene el error actual de rango, no el de mínimo. | CA-F4 |
| Se generaron 0 preguntas | No llega a Revisa y publica (el backend responde `generation_failed`). | — |

## 7. Matriz CA → tests

| CA | Tests | Resultado |
|---|---|---|
| CA-F1 | `CAF1_GenerationNotesRoundTripThroughTheApi`, `CAF1_StepTwoShowsNotesWithCounter` | ✅ verde |
| CA-F2 | `CAF2_NotesAreVisibleAndCandidateInstructionsStayInMoreOptions` | ✅ verde |
| CA-F3 | `CAF3_ShowsBackendErrorUnderNotes` | ✅ verde |
| CA-F4 | `CAF4_MinQuestionsPerCompetency` (lógica), `CAF4_StepTwoShowsMinimumError` | ✅ verde |
| CA-F5 | `CAF5_PartialGenerationNotice` (lógica), `CAF5_ReviewShowsGeneratedOfRequested` | ✅ verde (+ `CAF5_NoNotice_WhenEveryQuestionWasGenerated`) |
| CA-F6 | Revisión impeccable al cerrar | ✅ detector impeccable sin hallazgos; revisado en navegador (escritorio y móvil) |
