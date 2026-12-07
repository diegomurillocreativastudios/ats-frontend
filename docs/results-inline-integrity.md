# Resultados y suite: antifraude unificado en línea (sin modal)

**Estado:** aprobada; ampliación (CA-9 a CA-11) aprobada por Erick · **Tarea Odoo:** sin código (pedido directo de Erick) · **Rama:** `feature/results-inline-integrity` (FE)

## 1. Contexto y objetivo

El bloque de resultado de un assignment (`AssignmentResultSessions`) reúne el antifraude unificado: riesgo de integridad, cámara, línea de tiempo por pregunta, resumen con IA y respuestas abiertas. Hoy solo se ve completo en dos sitios:

- **Resultados** (`/portal-pruebas/resultados`): dentro de un modal (`PruebasResultsDetailModal`) que se abre desde la tabla **Detalle**.
- **Suite de la postulación** (`/portal-rrhh/vacantes/{id}/candidatos/{profile}/evaluaciones`): solo en la pestaña **psicométrica**. La pestaña **técnica** muestra solo el reporte de puntaje (`AssessmentGlobalResultReport`), sin antifraude.

El objetivo es que RRHH vea el antifraude en los dos sitios, sin modal.

## 2. Alcance

**Dentro:**
- Suite, pestaña técnica: añadir `AssignmentResultSessions` (con `kind="technical"`) debajo del reporte de puntaje.
- Resultados: sustituir el modal por un panel en línea, debajo de la tabla, con el mismo contenido.
- Resultados, panel psicométrico: el mismo panel en línea, debajo de su tabla de respondentes.
- Diálogo de envío de la etapa de evaluación: **Ver resultados** lleva a la suite de la postulación, con la pestaña de esa prueba abierta.
- La suite acepta `?assignmentId=` para abrir una pestaña concreta.
- Se elimina `PruebasResultsDetailModal`. Un resultado se ve en dos sitios: **Resultados** (comparar candidatos, panel en línea) y la **suite** (un candidato). `AssignmentResultSessions` pasa a su propio archivo (`assignment-result-sessions.tsx`).

**Fuera:**
- Backend: **no hay cambios** de endpoints, DTOs ni esquema.
- Contenido del bloque (riesgo, cámara, línea de tiempo, resumen IA): se reutiliza tal cual.
- Panel psicométrico de la suite: sin cambios.

## 3. Criterios de aceptación

- **CA-1 · Antifraude en la pestaña técnica.** *Dado* una suite con una prueba técnica que tiene `globalResult`, *cuando* RRHH abre su pestaña, *entonces* ve el reporte de puntaje y, debajo, el bloque de resultado: riesgo de integridad, cámara y el botón **Ver detalle** de la línea de tiempo.
- **CA-2 · Sin badge repetido.** *Dado* la pestaña técnica de la suite, *cuando* se pinta el bloque, *entonces* no aparece el badge "Técnica" (la pestaña ya lo dice), igual que hoy en la psicométrica.
- **CA-3 · Resultados sin modal.** *Dado* la tabla **Detalle** en Resultados, *cuando* RRHH pulsa la fila de un candidato, *entonces* no se abre ningún diálogo (`role="dialog"`). El resultado aparece en un panel en la misma página, debajo de la tabla, con título "Resultado de {candidato}".
- **CA-4 · Contenido del panel.** *Dado* el panel en línea de Resultados, *cuando* carga, *entonces* muestra lo mismo que mostraba el modal: tipo de prueba, intentos, riesgo, cámara, línea de tiempo (solo técnicas), resumen con IA y respuestas abiertas.
- **CA-5 · Cambiar y cerrar.** *Dado* un panel abierto, *cuando* RRHH pulsa otra fila, *entonces* el panel muestra a ese candidato. Si pulsa **Cerrar**, el panel desaparece.
- **CA-6 · Foco y scroll.** *Dado* que RRHH pulsa una fila, *cuando* se abre el panel, *entonces* la página hace scroll hasta el panel y el foco pasa a su título. La fila abierta queda marcada (`aria-current` o `aria-expanded`).
- **CA-7 · Cambio de selección.** *Dado* un panel abierto, *cuando* RRHH cambia la prueba, la vacante o la versión, *entonces* el panel se cierra.
- **CA-9 · Psicométricas sin modal.** *Dado* una prueba psicométrica en Resultados, *cuando* RRHH pulsa un respondente, *entonces* no se abre ningún diálogo. El resultado aparece en el panel en línea debajo de la tabla, con foco en el título. Al cerrarlo, la tabla se recarga (puede haber un resumen con IA nuevo), como hacía el modal.
- **CA-10 · Etapa de evaluación → suite.** *Dado* el diálogo de envío de la etapa con una prueba que tiene resultado, *cuando* RRHH pulsa **Ver resultados**, *entonces* navega a `/portal-rrhh/vacantes/{vacancyId}/candidatos/{candidateProfileId}/evaluaciones?applicationId={applicationId}&assignmentId={assignmentId}`. No se abre un modal encima del diálogo. Si no se conoce el perfil del candidato, el botón no aparece.
- **CA-11 · Pestaña por URL.** *Dado* la suite abierta con `?assignmentId=X`, *cuando* carga, *entonces* la pestaña activa es la de X. Si X no está en la suite, se usa la regla actual (la primera técnica con resultado).
- **CA-8 · i18n.** El texto nuevo ("Cerrar") usa claves existentes o nuevas en es/en/de/fr/it. El título reutiliza `resultsComparison.detail.title`.

## 4. Contratos

Sin cambios de API. Componentes:
- `AssignmentResultSessions` (misma firma) se mueve a `components/pruebas/results/assignment-result-sessions.tsx`.
- Nuevo `PruebasResultsDetailPanel { assignmentId, candidateName, kind, testTitle, onClose }`, que sustituye al modal en la tabla Detalle.
- `AssessmentStageSendDialog` y `AssessmentStageOpenButton` reciben `vacancyId` y `candidateProfileId` (opcionales) para construir el enlace a la suite.
- `ApplicationAssessmentSuiteView` recibe `initialAssignmentId` (opcional).
- `PruebasResultsComparisonTable` recibe `activeAssignmentId` (opcional) para marcar la fila abierta.

## 5. Modelo de datos

Sin cambios.

## 6. Flujo

- **Resultados:** se elige prueba, vacante y versión → tabla **Detalle** → pulsar una fila → panel debajo de la tabla (scroll y foco) → **Cerrar**, o pulsar otra fila.
- **Suite:** pestaña técnica → reporte de puntaje → bloque de resultado con el antifraude.

## 7. Casos borde

| Caso | CA |
|---|---|
| Técnica sin `globalResult` pero con sesiones: hoy cae en el panel "psicométrico". Se mantiene, con el `kind` del assignment si se conoce | CA-1 |
| Sesión sin `integrity` ni `integrityLevel`: no hay panel de riesgo ni línea de tiempo (comportamiento actual del bloque) | CA-1, CA-4 |
| Error al cargar el resultado en el panel: `ErrorState` con **Reintentar** (comportamiento actual) | CA-4 |
| Cambio de página u orden de la tabla con el panel abierto: el panel sigue abierto | CA-5 |
| Diálogo abierto tras mover la tarjeta de etapa: el perfil se toma del postulante movido | CA-10 |
| `assignmentId` de la URL que no pertenece a la postulación | CA-11 |

## 8. Implicaciones y riesgos

- Los tests que buscan el modal (`pruebas-results-comparison-ui.test.tsx`, `pruebas-results-psychometric-ui.test.tsx`, `assessment-stage-send-dialog.test.tsx`) se actualizan, porque el CA-3 cambia el contrato de la UI.
- En la suite, la pestaña técnica hace una llamada más (`GET recruiter/assessments/assignments/{id}/result`), además de la que ya hace para el puntaje.
- En una pantalla larga, el panel debajo de la tabla obliga a hacer scroll. Por eso el CA-6 pide scroll y foco.

## 9. Matriz CA → tests

| CA | Test(s) | Archivo |
|---|---|---|
| CA-1 | `CA1_TechnicalTab_ShowsIntegrityBlockBelowScore` | `tests/unit/application-assessment-suite-view.test.tsx`  |
| CA-2 | `CA2_TechnicalTab_HidesKindBadge` | ídem |
| CA-3 | `CA3_RowClick_OpensInlinePanel_NoDialog` | `tests/unit/pruebas-results-comparison-ui.test.tsx` |
| CA-4 | `CA4_InlinePanel_ShowsSessionIntegrityAndWebcam` | ídem |
| CA-5 | `CA5_OtherRowSwitches_CloseHides` | ídem |
| CA-6 | `CA6_OpenPanel_FocusesTitle_MarksRow` | ídem |
| CA-7 | `CA7_SelectionChange_ClosesPanel` | ídem |
| CA-9 | `CA9_PsychometricRow_OpensInlinePanel_NoDialog` | `tests/unit/pruebas-results-psychometric-ui.test.tsx` |
| CA-10 | `CA10_ViewResults_LinksToSuiteWithAssignment`, `CA10_NoProfile_HidesViewResults` | `tests/unit/assessment-stage-send-dialog.test.tsx` |
| CA-11 | `CA11_AssignmentIdParam_SelectsTab`, `CA11_UnknownAssignmentId_FallsBack` | `tests/unit/application-assessment-suite-view.test.tsx` |
| CA-8 | test existente de paridad i18n | — |
