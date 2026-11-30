> Copia de la spec del backend (`ats-backend/docs/t2849-candidate-access.md`, rama `feature/t2849-candidate-access`). La fuente es la del backend.

# T2849 — Acceso seguro a la evaluación por enlace y portal del candidato

Estado: **aprobada e implementada** (2026-11-30). Todos los CA con test en verde (matriz). Rama: `feature/t2849-candidate-access` (desde `origin/develop` @ `92cc770`).

## 1. Contexto y objetivo

Tarea Odoo `project.task` 2849 (proyecto 26-00021 ATS, hito *PTP 04 · Aplicación al candidato*, 8 h). Sin comentarios en Odoo.

> El candidato entra a su prueba con un enlace seguro sin crear cuenta; si ya tiene cuenta, también la ve en su portal.

Lo que pide el ticket:

| # | Requisito del ticket | Qué existe hoy en `develop` (BE `92cc770`, FE `88f236e`) | Hueco |
|---|---|---|---|
| R1 | Pantalla de acceso por enlace | **BE:** `AssessmentsTakeController` `api/assessments/take/{token}` (GET/start/answers/submit), `[AllowAnonymous]`, rate limit `public-assessment-take`, contrato en `docs/portal-pruebas/toma-anonima-por-token.md`. **FE:** `app/assessments/take/[token]/page.tsx` + `components/candidato/assessments/public-assessment-take.tsx` + `lib/api/public-assessment-take.ts`, con tests unitarios (commit `bee7809`, Carlos/T2785). `noindex`, `no-referrer`. | Ninguno funcional. Solo verificación E2E (CA-1). |
| R2 | Sección "Mis pruebas" en el portal | **BE:** `CandidateAssessmentPortalController` (`api/candidate/assessments/assignments`, detalle, `take`, `sessions`, `sessions/{id}/answers`, `sessions/{id}/submit`) y `CandidateAssessmentTakeController`. **FE:** `/portal-candidato/evaluaciones`, detalle, `/evaluacion/[assignmentId]`. | **Ya no hay rutas rotas** (lo de nov-17 está resuelto: las 6 rutas que llama `lib/api/candidate-assessments.ts` existen). Quedan huecos de contrato, ver G1–G3. |
| R3 | Mensajes claros si venció, se canceló o ya se usó | **Enlace:** el FE mapea por `code` los 13 códigos estables (`link_invalid`, `assessment_expired`, `assessment_cancelled`, `assessment_completed`, `time_up`, …). **Portal:** mapea `expired/cancelled/completed/attempts_exhausted/time_up/session_closed/application_closed`. | G2: en el portal, `retry_not_authorized` y `validation` se muestran como "No encontramos esta evaluación". |
| R4 | Retomar una prueba a medias con el mismo enlace | **BE:** `start` idempotente (mismo `sessionId`/`deadlineAtUtc`), GET devuelve `answers` guardadas, reloj de servidor (T2790). **FE:** el enlace rehidrata respuestas y salta a la primera sin responder. | Enlace: G4 (reloj). Portal: G1 (reloj). |

### Huecos reales

- **G1 — Reloj del portal usa el reloj del dispositivo.** `candidate-assessment-take.tsx` calcula `Date.parse(deadlineAt) - Date.now()`. `CandidateAssessmentSessionDto` / `CandidateAssessmentTakePayloadDto` no traen `serverNowUtc` ni `remainingSeconds` (los DTO del enlace sí). Un reloj desfasado del candidato muestra tiempo falso o cierra antes de tiempo. → **Cambio BE aditivo + FE.**
- **G2 — Mensajes de error del portal.** `candidate-assessment-take.tsx` mapea por `code`, pero los códigos que no están en `GATE_CODES` (`retry_not_authorized`, `validation`) caen en el estado `not_found` y el candidato lee "No encontramos esta evaluación", que es falso. `KNOWN_ERROR_CODES` tampoco incluye `retry_not_authorized`. → **FE.** *(Corrección tras escribir los tests: `resolveCandidateAssessmentErrorMessage`, que sí usa `body.message`, no se llama desde ningún componente; se puede borrar al implementar.)*
- **G3 — Mismo candidato, dos caminos.** Un candidato con cuenta puede abrir la prueba por enlace o por portal. Ambos caminos usan la misma asignación y sesión (comparten servicio), pero no está cubierto por test que lo que empieza en uno se retome en el otro sin reiniciar reloj ni perder respuestas. → **Test BE de integración**, sin código nuevo esperado.

- **G4 — Reloj de la página por enlace usa el reloj del dispositivo.** *(Añadido tras la revisión visual del 2026-11-27.)* `public-assessment-take.tsx` calcula `Date.parse(deadlineAtUtc) - Date.now()` (líneas 88 y 105) y `lib/api/public-assessment-take.ts` descarta `serverNowUtc` y `remainingSeconds`, aunque el backend ya los envía en el GET y en `start` y `toma-anonima-por-token.md` pide usarlos. Mismo riesgo que G1. → **Solo FE**, sin cambio de contrato.

Objetivo: cerrar G1–G4 y dejar R1–R4 verificados con tests ligados a CA. La interfaz de resolución en sí (tipos de pregunta, progreso, confirmación, pantalla final) es **T2851**; aquí no se rediseña.

## 2. Alcance / fuera de alcance

**Dentro**
- BE: `serverNowUtc` y `remainingSeconds` en las respuestas del portal (G1). Test de convergencia enlace ↔ portal (G3).
- FE (`ats-frontend`): reloj del portal desde servidor (G1); reloj de la página por enlace desde servidor (G4); mapeo de errores del portal por `code` con textos i18n es/en (G2); verificación de la página por enlace (R1, R3, R4).

**Fuera**
- Envío, reenvío, recordatorios, estado de invitación, correo: **T2850** (Carlos; base ya en `dc2a743`/T2785).
- Sección de pruebas en la ficha del candidato (reclutador): **T2848** (Carlos).
- Rediseño de la interfaz de respuesta y tipos de pregunta: **T2851**.
- Unificar los dos vocabularios de error (`assessment_expired` vs `expired`): cambiaría contratos publicados. Se mantienen ambos y el FE mapea cada uno.
- Vincular un enlace anónimo con una cuenta (login desde el enlace).

## 3. Criterios de aceptación

**CA-1 (R1) Acceso por enlace válido.** Dado una asignación `Pending` con token vigente, cuando el candidato abre `/assessments/take/{token}` sin sesión, entonces ve título, instrucciones, duración e intentos, y puede iniciar sin crear cuenta.

**CA-2 (R3) Enlace inválido o reemplazado.** Dado un token inexistente o rotado por reenvío/copiar enlace, cuando se abre, entonces el BE responde 404 `link_invalid` y el FE muestra "Este enlace ya no es válido, pide uno nuevo a RRHH" sin distinguir ambos casos.

**CA-3 (R3) Enlace vencido / cancelado / ya enviado.** Dado una asignación expirada, cancelada o completada, cuando se abre su enlace, entonces el BE responde 410 con `assessment_expired` / `assessment_cancelled` / `assessment_completed` y el FE muestra un mensaje específico para cada uno, sin botón de iniciar.

**CA-4 (R4) Retomar por enlace.** Dado un intento abierto con respuestas guardadas, cuando el candidato vuelve a abrir el mismo enlace, entonces se recuperan las respuestas, el `sessionId` y el `deadlineAtUtc` son los mismos y el tiempo restante no se reinicia.

**CA-5 (R2) Mis pruebas.** Dado un candidato autenticado con asignaciones en distintos estados, cuando abre `/portal-candidato/evaluaciones`, entonces ve solo sus asignaciones con su estado, y "Iniciar"/"Continuar" solo en `Pending`/`InProgress`.

**CA-6 (G1) Reloj del servidor en el portal.** Dado un intento abierto con límite de tiempo, cuando el candidato pide `GET .../assignments/{id}/take` o crea/retoma sesión, entonces la respuesta incluye `serverNowUtc` y `remainingSeconds`, y el FE calcula la cuenta regresiva con esos valores aunque el reloj del dispositivo esté desfasado.

**CA-7 (G2) Errores del portal legibles.** Dado cualquier código del portal (`not_found`, `expired`, `cancelled`, `completed`, `attempts_exhausted`, `application_closed`, `session_closed`, `time_up`, `retry_not_authorized`, `validation`), cuando el BE lo devuelve, entonces el FE muestra un texto i18n propio del código y nunca el `message` del backend.

**CA-8 (G3) Un candidato, dos caminos.** Dado un candidato con cuenta que inició su prueba por enlace y guardó respuestas, cuando la abre desde el portal (o al revés), entonces continúa la misma sesión con las mismas respuestas y el mismo `deadline`.

**CA-9 (seguridad) Aislamiento.** Dado un candidato autenticado, cuando pide una asignación que no es suya por el portal, entonces recibe 404 `not_found` (no 403, no se revela existencia). Dado un token, solo da acceso a su asignación.

**CA-10 (G4) Reloj del servidor en el enlace.** Dado un intento abierto con límite de tiempo y un dispositivo con el reloj desfasado, cuando el candidato abre o retoma la prueba por enlace, entonces la cuenta regresiva parte de `remainingSeconds` (o de `deadlineAtUtc − serverNowUtc`) del backend, y no cierra la prueba por tiempo agotado mientras el servidor diga que queda tiempo.

**CA-11 (presentación) Página por enlace pulida.** *(Añadido el 2026-11-30 a pedido de Erick.)* Dado un candidato en la página por enlace, cuando pasa por carga, bienvenida, preguntas, confirmación, cierre o un estado de error, entonces:
- la carga muestra un esqueleto de la tarjeta en vez de solo texto;
- la bienvenida muestra preguntas, duración y fecha límite como etiquetas con icono;
- al cambiar de pregunta, la nueva entra en la dirección del movimiento (adelante desde la derecha, atrás desde la izquierda);
- el contador cambia de tono con 5 min o menos (aviso) y con 1 min o menos (urgente);
- cada estado de error tiene su icono, y el cierre muestra un check que se dibuja una sola vez;
- con `prefers-reduced-motion: reduce` no hay animaciones y todo el contenido queda visible.

Es solo presentación: no cambia textos, flujo ni contratos. La interfaz de respuesta de fondo sigue siendo de T2851.

## 4. Contratos

Sin endpoints nuevos.

| Endpoint | Cambio |
|---|---|
| `GET api/assessments/take/{token}` y resto del enlace | Sin cambios. |
| `GET api/candidate/assessments/assignments/{id}/take` → `CandidateAssessmentTakePayloadDto` | **Cambio aditivo:** `serverNowUtc: DateTime` (siempre) y `remainingSeconds: int?` (solo con intento abierto con límite). |
| `POST .../assignments/{id}/sessions`, `PUT .../sessions/{id}/answers`, `POST .../sessions/{id}/submit` → `CandidateAssessmentSessionDto` | **Cambio aditivo:** mismos dos campos. |
| Errores del portal | Sin cambios (`{ code, message }` + cabecera `X-Error-Code`). |

Campos aditivos: no rompen clientes existentes. XML `<summary>` en ambos.

## 5. Modelo de datos

Sin cambios. Sin migración. `remainingSeconds` se calcula con `deadline` ya persistido (T2790).

## 6. Flujo

```
Correo / copiar enlace (T2850) ──► /assessments/take/{token}  (anónimo)
                                     ├─ 404 link_invalid ─► pantalla "enlace no válido"
                                     ├─ 410 expired/cancelled/completed ─► pantalla de estado
                                     └─ 200 ─► bienvenida ─► start (idempotente) ─► responder (T2851) ─► submit
Portal (login Candidate) ──► /portal-candidato/evaluaciones ─► detalle ─► /evaluacion/{assignmentId}
                                     └─ misma AssessmentAssignment / sesión que el enlace (CA-8)
```

## 7. Casos borde

| Caso | CA |
|---|---|
| Token rotado mientras el candidato tiene la prueba abierta: siguiente guardado devuelve `link_invalid`; el FE muestra el estado sin perder lo ya guardado en BE. | CA-2 |
| Recarga de página a mitad del intento. | CA-4 |
| Tiempo agotado mientras la pestaña estaba cerrada: al volver, `assessment_completed` (sin intentos) o `canAnswer=false`. | CA-3, CA-4 |
| Reloj del dispositivo adelantado/atrasado varias horas. | CA-6, CA-10 |
| Candidato con cuenta abre el enlace en otro navegador mientras tiene el portal abierto. | CA-8 |
| `retry_not_authorized` al pedir otro intento desde el portal. | CA-7 |
| Asignación de otro candidato por URL manipulada. | CA-9 |
| Rate limit superado en el enlace (`429 rate_limited`). | CA-3 (mensaje de estado) |

## 8. Implicaciones y riesgos

- **T2850 (Carlos):** genera el enlace (`TakeUrl` desde `AssessmentSettings:PublicTakeBaseUrl`; `null` si no está configurada → el FE arma `${origin}/assessments/take/{token}`). Si `PublicTakeBaseUrl` falta en algún ambiente, los correos salen sin enlace. Revisar configuración en los 5 ambientes antes de QA.
- **T2848 (Carlos):** "otro intento" desde la ficha genera el `retry_not_authorized`/autorización que el portal debe mostrar bien (CA-7).
- **T2851:** reutiliza `public-assessment-take.tsx` y `candidate-assessment-take.tsx`. Hoy hay **dos componentes de toma** (365 y 612 líneas) con lógica duplicada. Recomendación: que T2851 los unifique; T2849 solo toca reloj y errores para no chocar. Coordinar quién edita esos archivos.
- El FE local está en `feature/t2780-generation-summary`; la rama FE de 2849 debe salir de `develop` del FE.
- Riesgo bajo de contrato: cambios BE solo aditivos.

## 9. Matriz CA → tests

| CA | Test(s) |
|---|---|
| CA-1 | FE existente: `public-assessment-take.test.tsx` › "muestra la bienvenida…", "comienza, guarda la respuesta y envía" |
| CA-2 | BE existente: `AssessmentTakeServiceTests` (token revocado → `link_invalid`). FE existente: `public-assessment-take.test.tsx` › "muestra el estado link_invalid" |
| CA-3 | BE existente: `AssessmentTakeServiceTests`. FE: "muestra el estado assessment_expired / assessment_completed / rate_limited" (existentes) + `CA3_ShowsCancelledState_WithoutStartButton` (nuevo, verde) |
| CA-4 | BE existente: start idempotente (`AssessmentServerTimerTests`). FE: `public-assessment-take.test.tsx` › `CA4_ResumesWithSameLink_RestoresSavedAnswers` (nuevo, verde) |
| CA-5 | BE existente: `AfterRecruiterAssign_OwnerListsAndTakes_OtherCandidateGetsNotFound`. FE existente: `candidate-assessments-list.test.tsx` |
| CA-6 | BE (verde): `CA6_PortalTakeAndSession_ExposeServerNowAndRemainingSeconds`. FE (verde): `candidate-assessment-take.test.tsx` › `CA6_PortalTimer_UsesServerClock_WhenDeviceClockIsSkewed` |
| CA-7 | FE (verde): `candidate-assessment-take.test.tsx` › `CA7_PortalError_retry_not_authorized_…`, `CA7_PortalError_validation_…` |
| CA-8 | BE: `CA8_StartedByLink_ResumedFromPortal_KeepsSessionAnswersAndDeadline`, `CA8_StartedFromPortal_ResumedByLink_KeepsSessionAnswersAndDeadline` (verdes de entrada: caracterizan G3, como preveía la spec) |
| CA-9 | BE existente: `AfterRecruiterAssign_OwnerListsAndTakes_OtherCandidateGetsNotFound` |
| CA-10 | FE (verde): `public-assessment-take.test.tsx` › `CA10_LinkTimer_UsesServerClock_WhenDeviceClockIsSkewed` |
| CA-11 | Verificación visual (video del recorrido, 2026-11-30) + suite de `public-assessment-take.test.tsx` en verde (sin cambio de comportamiento) |

## 10. Preguntas abiertas para Erick

1. Ticket dice "[T2787?]" en el título del encargo; Odoo lo nombra solo T2849. ¿Hay otra tarea 2787 que solape?
2. ¿Aceptas que la unificación de los dos componentes de toma quede en T2851 y no aquí?
3. Nota FE: ¿la spec FE va como copia en `ats-frontend/docs/t2849-candidate-access.md` en su rama, o basta con esta?
