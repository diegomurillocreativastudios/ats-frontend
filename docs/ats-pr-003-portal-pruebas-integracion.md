# ATS-PR-003 · Integración del Wizard y Regeneración IA en Portal Pruebas

Estado: **propuesta (pendiente de OK de Erick)** · Depende de: ATS-PR-003 (`feature/ats-pr-003-assessment-wizard`, MR !47 backend y MR !23 frontend).

## 1. Contexto y objetivo

Hoy el wizard de evaluaciones con IA y la regeneración por pregunta viven únicamente bajo `/portal-rrhh/vacantes/[id]/pruebas`. Quien entra por **Portal Pruebas** (`/portal-pruebas/evaluaciones`) solo ve el editor manual (`PruebasEvaluationEditor`), sin acceso al wizard con IA, sin indicador de origen en la lista y sin regeneración por pregunta al editar una prueba.

Esta spec integra los **3 niveles** en `portal-pruebas` reutilizando al máximo los componentes y servicios ya construidos en ATS-PR-003 y con UI diseñada/revisada bajo **`impeccable`**.

## 2. Alcance (3 niveles)

| Nivel | Qué incluye | Capas |
|---|---|---|
| **Nivel 1 · Entrada y origen en lista** | Botón **Nueva con IA** (detrás de `SHOW_VACANCY_ASSESSMENT_WIZARD`) en `/portal-pruebas/evaluaciones` junto a **Nueva evaluación**; modal selector de vacante (`fetchRecruiterVacancyOptions`); badge de **origen** (`Generada con IA`, `Plantilla`, `Catálogo IPIP`, `Manual`) en la lista de evaluaciones. | Solo FE |
| **Nivel 2 · Wizard nativo en `portal-pruebas`** | Nueva ruta `/portal-pruebas/evaluaciones/nueva-ia` usando el layout de `portal-pruebas` (`PortalPageHeader` / shell de Pruebas) y el mismo `AssessmentWizardScreen`. Si no viene `?vacancyId=...`, muestra selector de vacante antes de crear el borrador. Al finalizar («Volver a Pruebas» / «Enviar ahora»), permanece en `portal-pruebas`. | Solo FE |
| **Nivel 3 · Regenerar pregunta en editor de prueba** | Endpoint `POST api/recruiter/assessments/tests/{testId}/questions/{questionId}/regenerate` para pruebas `Technical` con versión borrador abierta (`OpenDraft`); botón **Regenerar con IA** por pregunta dentro de `PruebasEvaluationEditor` (en modo edición, sobre pruebas técnicas con borrador abierto). | BE + FE |

**Fuera de alcance**
- Crear evaluaciones con IA **sin vacante asociada** (el wizard sigue requiriendo una vacante como contexto).
- Cambiar el flujo de `PruebasEvaluationEditor` en modo creación manual o pruebas psicométricas (`IPIP` no usa IA).

## 3. Criterios de aceptación

**CA-P1 · Entrada y origen en `/portal-pruebas/evaluaciones` (Nivel 1)**
Dada la lista de evaluaciones en `portal-pruebas`, cuando `SHOW_VACANCY_ASSESSMENT_WIZARD` está activo, entonces aparece el botón **Nueva con IA** junto a **Nueva evaluación**. Al pulsarlo, se abre un `Modal` para elegir una vacante abierta y, al confirmar, navega a `/portal-pruebas/evaluaciones/nueva-ia?vacancyId={id}`. Con el flag apagado, el botón **Nueva con IA** no se muestra.
Cada tarjeta/fila de evaluación muestra además su origen (`Generada con IA`, `Plantilla`, `Catálogo IPIP` o `Manual`) cuando esté disponible.

**CA-P2 · Ruta nativa `/portal-pruebas/evaluaciones/nueva-ia` (Nivel 2)**
Dado un reclutador en `/portal-pruebas/evaluaciones/nueva-ia?vacancyId={id}&draft={draftId?}`, entonces se renderiza `AssessmentWizardScreen` dentro del marco visual de `portal-pruebas` (sin redirigir a `portal-rrhh`), manteniendo guardado automático, paso 4 con vista previa rápida y regeneración por pregunta, y enlaces de retorno hacia `/portal-pruebas/evaluaciones`.
Si entra sin `?vacancyId=...` y sin `?draft=...`, se muestra un selector de vacante para iniciar el borrador.

**CA-P3 · Regenerar una pregunta sobre cualquier prueba `Technical` en borrador (Nivel 3 · Backend / CA-21)**
Dada una prueba `Technical` perteneciente a la empresa del reclutador, con una versión borrador abierta (`OpenDraft`) y una `questionId` dentro de esa versión, cuando se llama a `POST api/recruiter/assessments/tests/{testId}/questions/{questionId}/regenerate`, entonces el backend:
1. Obtiene el contexto de la prueba (`RoleTitle ?? Title`, `Area`, `Seniority`, `Language ?? "es"`) y, si tiene `VacancyId` (o un `AssessmentWizardDraft` ligado), los requisitos/configuración de la vacante.
2. Invoca `IAssessmentGenerator.RegenerateQuestionAsync` preservando `Type`, `SectionKey` y `CompetencyKey` de la pregunta original.
3. Si cumple las reglas G-4, reemplaza **únicamente esa pregunta** mediante `UpdateQuestionAsync` y devuelve `200` con `AssessmentTestDetailDto`.
4. Errores: `404` si la prueba o pregunta no existe o es de otra empresa; `409` si la prueba es `Psychometric` o no tiene borrador abierto; `502 generation_unavailable` / `generation_failed` si el proveedor no está disponible o falla.

**CA-P4 · Regenerar pregunta desde `PruebasEvaluationEditor` (Nivel 3 · Frontend)**
Dado `PruebasEvaluationEditor` en `mode="edit"` sobre una prueba `Technical` con `testId` y `SHOW_VACANCY_ASSESSMENT_WIZARD` activo, cada pregunta existente (guardada en servidor) muestra la acción **Regenerar con IA**. Al pulsarla, llama a `regenerateAssessmentQuestion(testId, questionId)`, muestra estado de carga solo en esa pregunta y actualiza su enunciado y opciones/respuestas en el editor sin perder las demás preguntas ni cerrar el modal/página. Ante `generation_unavailable` o `generation_failed`, muestra aviso claro y conserva la pregunta original.

**CA-P5 · Calidad visual (`impeccable`) y accesibilidad**
Todos los nuevos controles (modal selector de vacante, ruta `nueva-ia` en `portal-pruebas`, badges de origen y botón **Regenerar con IA** en el editor) reutilizan `Button`, `Modal`, `searchable-select` / `<select>`, tokens de `DESIGN.md`, cumplen `aria-live` en errores y no producen desbordamiento horizontal a `375 px`.

## 4. Contratos

- **Nuevo endpoint BE**: `POST api/recruiter/assessments/tests/{testId:guid}/questions/{questionId:guid}/regenerate` → `200 AssessmentTestDetailDto` | `404` | `409` | `502`.
- **Nuevo helper FE**: `regenerateAssessmentQuestion(testId: string, questionId: string): Promise<AssessmentTestDetailView>` en `lib/api/recruiter-assessments-tests.ts`.
- **Prop opcional en `AssessmentWizardScreen`**: `testsHref?: string` y `assignHref?: string` (por defecto `/portal-rrhh/vacantes/${vacancyId}/pruebas`, y en `portal-pruebas` `/portal-pruebas/evaluaciones` y `/portal-pruebas/asignaciones`).

## 5. Casos borde

| Caso | Resultado | CA |
|---|---|---|
| No hay vacantes abiertas al abrir el selector | Estado vacío claro con enlace a `/portal-rrhh/vacantes` | CA-P1 |
| Pregunta recién agregada en el editor aún no guardada en servidor | El botón **Regenerar con IA** solo aparece en preguntas ya persistidas (con `id` de servidor) | CA-P4 |
| Prueba `Psychometric` o sin borrador abierto | Backend responde `409`; el editor no muestra **Regenerar con IA** en psicométricas | CA-P3, CA-P4 |
| `AssessmentGeneration:Provider = Unavailable` | Responde `502 generation_unavailable`; el editor muestra aviso claro sin alterar la pregunta | CA-P3, CA-P4 |

## 6. Matriz CA → tests prevista

- **Backend (`AssessmentWizardTests.cs` / `AssessmentDefinitionTests.cs`)**:
  - `CA21_RegenerateTestQuestionReplacesOnlyTargetQuestion`
  - `CA21_RegenerateTestQuestionRejectsPsychometricOrMissingOpenDraft`
  - `CA21_RegenerateTestQuestionRejectsForeignCompany`
- **Frontend (`tests/unit/`)**:
  - `CAP1_EvaluationsListShowsNewWithAiAndVacancyPicker`
  - `CAP1_EvaluationsListShowsOriginBadge`
  - `CAP2_PortalPruebasNewAiRendersWizardWithinPruebas`
  - `CAP4_EditorRegeneratesSingleQuestionWithAi`
  - `CAP4_EditorHandlesGenerationUnavailableWithoutLosingQuestion`
