# Resultados y suite: antifraude unificado en línea (sin modal)

**Estado:** revisión 3 pendiente de OK (página propia en vez de panel en línea; CA-3 a CA-7, CA-9, CA-12) · **Tarea Odoo:** sin código (pedido directo de Erick) · **Ramas:** `feature/results-inline-integrity` (FE) y una rama BE para el CA-12

## 1. Contexto y objetivo

El bloque de resultado de un assignment (`AssignmentResultSessions`) reúne el antifraude unificado: riesgo de integridad, cámara, línea de tiempo por pregunta, resumen con IA y respuestas abiertas. Hoy solo se ve completo en dos sitios:

- **Resultados** (`/portal-pruebas/resultados`): dentro de un modal (`PruebasResultsDetailModal`) que se abre desde la tabla **Detalle**.
- **Suite de la postulación** (`/portal-rrhh/vacantes/{id}/candidatos/{profile}/evaluaciones`): solo en la pestaña **psicométrica**. La pestaña **técnica** muestra solo el reporte de puntaje (`AssessmentGlobalResultReport`), sin antifraude.

El objetivo es que RRHH vea el antifraude en los dos sitios, sin modal.

## 2. Alcance

**Dentro:**
- Suite, pestaña técnica: añadir `AssignmentResultSessions` (con `kind="technical"`) debajo del reporte de puntaje.
- Resultados (técnicas y psicométricas): al pulsar una fila se navega a la página del resultado, `/portal-pruebas/resultados/{assignmentId}`. Esa página deja los datos de prueba (`mock-service`) y usa el endpoint real.
- Los filtros de Resultados (prueba, vacante, versión) viven en la URL, para volver a la misma tabla.
- Backend: `GET recruiter/assessments/assignments/{id}/result` añade el contexto del resultado (CA-12).
- Diálogo de envío de la etapa de evaluación: **Ver resultados** lleva a la suite de la postulación, con la pestaña de esa prueba abierta.
- La suite acepta `?assignmentId=` para abrir una pestaña concreta.
- Se elimina `PruebasResultsDetailModal`. Un resultado se ve en dos sitios: su **página propia** (desde Resultados) y la **suite** (desde la etapa de evaluación). Ninguno usa modal ni panel en línea. `AssignmentResultSessions` pasa a su propio archivo (`assignment-result-sessions.tsx`).

**Fuera:**
- Esquema de base de datos: **no hay migración**.
- Contenido del bloque (riesgo, cámara, línea de tiempo, resumen IA): se reutiliza tal cual.
- Panel psicométrico de la suite: sin cambios.

## 3. Criterios de aceptación

- **CA-1 · Antifraude en la pestaña técnica.** *Dado* una suite con una prueba técnica que tiene `globalResult`, *cuando* RRHH abre su pestaña, *entonces* ve el reporte de puntaje y, debajo, el bloque de resultado: riesgo de integridad, cámara y el botón **Ver detalle** de la línea de tiempo.
- **CA-2 · Sin badge repetido.** *Dado* la pestaña técnica de la suite, *cuando* se pinta el bloque, *entonces* no aparece el badge "Técnica" (la pestaña ya lo dice), igual que hoy en la psicométrica.
- **CA-3 · Resultado en página propia.** *Dado* la tabla **Detalle** en Resultados, *cuando* RRHH pulsa la fila de un candidato, *entonces* navega a `/portal-pruebas/resultados/{assignmentId}`. No se abre ningún diálogo ni panel en la pantalla de Resultados.
- **CA-4 · Contenido de la página.** *Dado* la página del resultado, *cuando* carga, *entonces* muestra el título "Resultado de {candidato}", la prueba, la vacante y el tipo, y debajo el bloque de resultado: intentos, riesgo, cámara, línea de tiempo (solo técnicas), resumen con IA y respuestas abiertas. Mientras carga hay un *skeleton*. Si falla, hay un error con **Reintentar**. Si el backend responde 404, hay un estado "Resultado no encontrado".
- **CA-5 · Volver.** *Dado* la página del resultado abierta desde Resultados, *cuando* RRHH pulsa **Volver a Resultados** (o Atrás del navegador), *entonces* vuelve a Resultados con la misma prueba, vacante y versión seleccionadas.
- **CA-6 · Filtros en la URL.** *Dado* Resultados, *cuando* RRHH elige prueba, vacante o versión, *entonces* la URL se actualiza (`?test=&vacancy=&version=`). Al abrir Resultados con esos parámetros, la selección se restaura. Un valor que no existe se ignora.
- **CA-7 · Enlace directo.** *Dado* un enlace a `/portal-pruebas/resultados/{assignmentId}` abierto en otra pestaña o compartido, *cuando* carga, *entonces* la página se muestra completa (con nombre, prueba y tipo) sin pasar por Resultados. **Volver a Resultados** lleva a Resultados con la prueba y la vacante del resultado.
- **CA-9 · Psicométricas.** *Dado* una prueba psicométrica en Resultados, *cuando* RRHH pulsa un respondente, *entonces* navega a la misma página de resultado (CA-3 a CA-5). Al volver, la tabla de respondentes se recarga (puede haber un resumen con IA nuevo).
- **CA-10 · Etapa de evaluación → suite.** *Dado* el diálogo de envío de la etapa con una prueba que tiene resultado, *cuando* RRHH pulsa **Ver resultados**, *entonces* navega a `/portal-rrhh/vacantes/{vacancyId}/candidatos/{candidateProfileId}/evaluaciones?applicationId={applicationId}&assignmentId={assignmentId}`. No se abre un modal encima del diálogo. Si no se conoce el perfil del candidato, el botón no aparece.
- **CA-11 · Pestaña por URL.** *Dado* la suite abierta con `?assignmentId=X`, *cuando* carga, *entonces* la pestaña activa es la de X. Si X no está en la suite, se usa la regla actual (la primera técnica con resultado).
- **CA-12 · Contexto del resultado (BE).** *Dado* `GET recruiter/assessments/assignments/{id}/result`, *cuando* responde 200, *entonces* incluye además `candidateName`, `testTitle`, `testId`, `kind` (`technical` o `psychometric`), `vacancyId`, `vacancyTitle` y `testVersionId`. Es un cambio aditivo: los campos actuales no cambian.
- **CA-8 · i18n.** Los textos nuevos ("Volver a Resultados", "Resultado no encontrado") usan claves nuevas en es/en/de/fr/it. El título reutiliza `resultsComparison.detail.title`.

## 4. Contratos

Un cambio aditivo de API (CA-12). Componentes:
- `AssignmentResultSessions` (misma firma) se mueve a `components/pruebas/results/assignment-result-sessions.tsx`.
- **Cambio aditivo de contrato (BE):** `AssessmentAssignmentResultDto` añade `candidateName`, `testTitle`, `testId`, `kind`, `vacancyId`, `vacancyTitle`, `testVersionId` (CA-12).
- `PruebasResultsDetailScreen` (`/portal-pruebas/resultados/[assignmentId]`) se reescribe sobre el endpoint real y `AssignmentResultSessions`. Se borra el panel en línea (`PruebasResultsDetailPanel`).
- Resultados lee y escribe `?test=&vacancy=&version=` en la URL.
- `AssessmentStageSendDialog` y `AssessmentStageOpenButton` reciben `vacancyId` y `candidateProfileId` (opcionales) para construir el enlace a la suite.
- `ApplicationAssessmentSuiteView` recibe `initialAssignmentId` (opcional).
- `PruebasResultsComparisonTable`: la fila navega a la página del resultado. Se quita `activeAssignmentId`.

## 5. Modelo de datos

Sin cambios.

## 6. Flujo

- **Resultados:** se elige prueba, vacante y versión (quedan en la URL) → tabla **Detalle** → pulsar una fila → página `/portal-pruebas/resultados/{assignmentId}` → **Volver a Resultados** con la misma selección.
- **Suite:** pestaña técnica → reporte de puntaje → bloque de resultado con el antifraude.

## 7. Casos borde

| Caso | CA |
|---|---|
| Técnica sin `globalResult` pero con sesiones: hoy cae en el panel "psicométrico". Se mantiene, con el `kind` del assignment si se conoce | CA-1 |
| Sesión sin `integrity` ni `integrityLevel`: no hay panel de riesgo ni línea de tiempo (comportamiento actual del bloque) | CA-1, CA-4 |
| Error al cargar el resultado: `ErrorState` con **Reintentar** | CA-4 |
| `assignmentId` inexistente o de otra empresa: 404 → "Resultado no encontrado" | CA-4 |
| Parámetros de URL de una prueba o vacante que ya no existe | CA-6 |
| Página abierta sin pasar por Resultados (enlace directo, informe, suite psicométrica) | CA-7 |
| Diálogo abierto tras mover la tarjeta de etapa: el perfil se toma del postulante movido | CA-10 |
| `assignmentId` de la URL que no pertenece a la postulación | CA-11 |

## 8. Implicaciones y riesgos

- Los tests que buscan el modal (`pruebas-results-comparison-ui.test.tsx`, `pruebas-results-psychometric-ui.test.tsx`, `assessment-stage-send-dialog.test.tsx`) se actualizan, porque el CA-3 cambia el contrato de la UI.
- En la suite, la pestaña técnica hace una llamada más (`GET recruiter/assessments/assignments/{id}/result`), además de la que ya hace para el puntaje.
- La página de detalle actual usa datos de prueba (`mock-service`) y tiene tests propios (`pruebas-results-ui.test.tsx`). Se reescriben, porque cambia de fuente de datos.
- Ya enlazan a esta ruta la suite (pestaña psicométrica), los informes (`lib/pruebas/reports.ts`) y `pruebas-results-list-screen`. Con el CA-12 esos enlaces pasan a mostrar datos reales.
- El CA-12 toca el backend. Es aditivo y sin migración, pero el frontend necesita el backend desplegado para mostrar nombre y prueba. Mientras no esté, la página muestra el bloque sin esos datos.

## 9. Matriz CA → tests

| CA | Test(s) | Archivo |
|---|---|---|
| CA-1 | `CA1_TechnicalTab_ShowsIntegrityBlockBelowScore` | `tests/unit/application-assessment-suite-view.test.tsx`  |
| CA-2 | `CA2_TechnicalTab_HidesKindBadge` | ídem |
| CA-3 | `CA3_RowClick_NavigatesToResultPage` | `tests/unit/pruebas-results-comparison-ui.test.tsx` |
| CA-4 | `CA4_ResultPage_ShowsContextAndBlock`, `CA4_ResultPage_404ShowsNotFound` | `tests/unit/pruebas-results-detail-page.test.tsx` |
| CA-5 | `CA5_BackLink_KeepsSelection` | ídem |
| CA-6 | `CA6_SelectionWrittenToUrl`, `CA6_SelectionRestoredFromUrl` | `tests/unit/pruebas-results-comparison-ui.test.tsx` |
| CA-7 | `CA7_DirectLink_BackUsesResultContext` | `tests/unit/pruebas-results-detail-page.test.tsx` |
| CA-9 | `CA9_PsychometricRow_NavigatesToResultPage` | `tests/unit/pruebas-results-psychometric-ui.test.tsx` |
| CA-10 | `CA10_ViewResults_LinksToSuiteWithAssignment`, `CA10_NoProfile_HidesViewResults` | `tests/unit/assessment-stage-send-dialog.test.tsx` |
| CA-11 | `CA11_AssignmentIdParam_SelectsTab`, `CA11_UnknownAssignmentId_FallsBack` | `tests/unit/application-assessment-suite-view.test.tsx` |
| CA-12 | `CA12_Result_IncludesCandidateTestAndVacancy` (BE integración) | `tests/MatchEngine.IntegrationTests` |
| CA-8 | test existente de paridad i18n | — |
