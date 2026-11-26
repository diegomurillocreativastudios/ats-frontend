---
version: 1
slug: "app-portal-rrhh-vacantes-id-pruebas-nueva-page-tsx"
primary_target: "app/portal-rrhh/vacantes/[id]/pruebas/nueva/page.tsx"
related_targets: ["app/portal-rrhh/vacantes/[id]/pruebas/page.tsx"]
---

## Scope

Wizard "Nueva evaluación con IA" desde la vacante (`/portal-rrhh/vacantes/[id]/pruebas/nueva`) y la pantalla Pruebas de la vacante (`/portal-rrhh/vacantes/[id]/pruebas`). Mode: Operate. Spec: `docs/ats-pr-003-wizard-frontend.md`.

## Audience and task

Reclutadores (agencia y empresas cliente) sin conocimientos de IA, en escritorio, varias veces por semana. Tarea: crear una evaluación técnica para una vacante sin escribir prompts, dejarla a medias y retomarla. Must avoid: look "mágico/IA" (brillos, chispas, morados), demasiados campos a la vez, salirse del estilo del portal RRHH.

## Direction contract

THESIS: La evaluación se arma mirando la vacante. Rechaza el wizard genérico que pide al reclutador re-escribir lo que la vacante ya dice: cada dato precargado muestra de dónde salió.

OWN-WORLD: El mundo RRHH existente: fondo #F4F7F2, tarjetas blancas con hairline rgba(87,88,91,.10), verde Applican (#6EB940 acción, #256D35 texto activo, #E8F5E0 fondos de selección), Inter en UI y Manrope en títulos, `Button`/`Input`/`Modal` del FE. Sin degradados ni iconos de IA.

STORY: El reclutador ve la vacante a la izquierda, decide el paso actual a la derecha con valores ya recomendados, avanza paso a paso sabiendo que todo se guarda, genera, revisa, publica y envía.

FIRST VIEWPORT: Cabecera con migas "Vacantes / {vacante} / Pruebas", título "Nueva evaluación con IA" e indicador horizontal de 5 pasos. Debajo, dos columnas: ficha "Desde la vacante" de ~300 px (puesto, área, seniority, requisitos como chips, idioma) y tarjeta del paso con título-pregunta y una frase guía. Barra inferior fija: estado de guardado a la izquierda, Atrás / Siguiente a la derecha. Bajo 1280 px la ficha se pliega en un resumen colapsable sobre el paso.

FORM: "La vacante al lado", position 7 on the ordered list, seed:097c81b7e5f2190f.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment

La etiqueta "· de los requisitos" junto a cada competencia precargada, y el total de pesos que cambia en vivo a "Suman 100 % ✓".
