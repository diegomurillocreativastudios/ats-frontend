# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Reclutadores de la agencia** (Creativa / ApplicanTree) que operan vacantes por cuenta de varias empresas cliente.
- **Reclutadores de las empresas cliente** (personal de RRHH), en su mayoría sin conocimientos técnicos ni de IA.

Ambos trabajan desde escritorio, con varias vacantes abiertas a la vez, y alternan entre la vacante, sus candidatos, entrevistas y pruebas.

- **Candidatos**: postulan y toman pruebas, también desde el móvil.

## Product Purpose

ApplicanTree es un ATS (Applicant Tracking System) SaaS: gestiona vacantes, candidatos, entrevistas, evaluaciones y contratación en un solo flujo. El éxito es que un reclutador sin formación técnica cubra una vacante con el candidato adecuado, con menos pasos manuales y con decisiones que pueda explicar.

## Positioning

- **IA para emparejar**: scoring y matching de candidatos con IA, con explicación del resultado.
- **Pruebas integradas**: evaluaciones técnicas (incluidas las generadas con IA) y psicométricas (IPIP) dentro del mismo flujo de la vacante, no en una herramienta aparte.
- **Regional (LatAm / España)**: pensado para el mercado hispano: idioma español primero, leyes de protección de datos por país, documentos de identidad locales (p. ej. DUI).

## Operating Context

- Portales por rol: `portal-rrhh` (reclutamiento), `portal-pruebas` (evaluaciones), `portal-admin`, `portal-candidato`, `portal-oportunidades` (público).
- El trabajo gira alrededor de la vacante: detalle de vacante → candidatos, entrevistas, resultados y pruebas.
- Las tareas vienen de Odoo y se construyen con especificación aprobada (SDD).

## Capabilities and Constraints

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, next-intl (es, en, de, fr, it; español primero), Vitest y Playwright.
- Llamadas al backend .NET a través del BFF `/api/bff`; no se crean clientes HTTP paralelos.
- La UI nueva reutiliza los componentes existentes (`components/ui`, `components/pruebas/shared`); un componente nuevo solo si no hay equivalente.
- La generación de evaluaciones con IA (ATS-PR-006) y la asignación automática (ATS-PR-036) aún no existen; la UI debe comunicarlo con claridad cuando el backend responda que no están disponibles.

## Brand Commitments

- Nombre oficial: **ApplicanTree** (`lib/app-brand.ts`), no "ApplicantTree".
- La identidad visual existente se conserva; ver la auditoría en `APPLICANTTREE_FRONTEND_UI_AUDIT.md`.

## Evidence on Hand

- Auditorías de UI: `APPLICANTTREE_FRONTEND_UI_AUDIT.md`, `PortalPruebasDesignAudit.md`, `PortalPruebasDesignCorrections.md`.
- Diseño de Portal Pruebas: `design/portal-pruebas.pen`.
- No hay testimonios, clientes nombrados ni métricas públicas; no deben inventarse.

## Product Principles

1. **Comprensible sin explicación**: cada pantalla se entiende sin ayuda externa; el reclutador no necesita saber de IA.
2. **La vacante es el centro**: todo lo que se hace por una vacante se encuentra desde la vacante.
3. **Nada se pierde**: el trabajo a medias se guarda y se puede retomar.
4. **Consistencia antes que novedad**: se extiende el sistema existente, no se inventa uno nuevo por pantalla.
5. **Decisiones explicables**: lo que decide la IA se muestra con su porqué y el reclutador tiene la última palabra.

## Accessibility & Inclusion

Objetivo WCAG 2.1 AA. Reclutadores en escritorio; candidatos también en móvil (sin scroll horizontal a 375 px).
