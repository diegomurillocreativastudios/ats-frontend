---
trigger: model_decision
description: Pipeline de deploy ATS (commit → dual push → Actions → Vercel), gates de CI y checklist qa. Usar al terminar trabajo en app/components/lib/tests o al hacer push.
---

# ATS frontend — deployment & CI

## Pipeline (orden real)

1. **Commit** en la rama de trabajo
2. **Push dual** a `origin` (GitLab) y `mirror` (GitHub) — skills `push-ats-develop` / `push-ats-test` / `push-ats-demo` / `push-ats-prod`
3. **GitHub Actions** en `mirror` (bloquea o alerta antes del deploy útil)
4. **Vercel CI/CD** despliega desde el remoto conectado

Un cambio “listo” no es solo que compile en local: debe sobrevivir Actions.

## Gates de GitHub Actions

| Workflow | Qué corre | Cuándo importa |
|----------|-----------|----------------|
| `spellcheck.yml` | `npm run spellcheck` (cspell en `app/`, `components/`, `lib/`) | Casi siempre al tocar TS/TSX ahí |
| `quality.yml` | `npm run lint` + `npm test` (Vitest) | Casi siempre; gate de FE-SEC-022 |
| `e2e.yml` | `npm ci` → build → Playwright | Cambios de flujos críticos / auth / portal |
| `supply-chain.yml` | CycloneDX Software Bill of Materials + attestation | Dependencias / Actions pins |

Branches que disparan Actions: `main`, `develop` (push y PR).

## Fallos frecuentes

1. **Vitest (`quality.yml`)** — UI cambió y el test de unidad quedó huérfano. Actualizar el test en el mismo commit. En el log de Actions, mira `Failed Tests`, no el `stderr` de PDFs ni avisos `act(...)`.
2. **cspell (`spellcheck.yml`)** — palabra válida (marca, API, español de producto): añadirla a `cspell-project-words.txt` (una por línea, orden alfabético), volver a correr `npm run spellcheck`, incluir el archivo en el mismo commit/PR. No inventar sinónimos solo para pasar CI.

## Checklist del agente al terminar cambios en `app|components|lib|tests`

1. Correr `npm run qa` (lint + Vitest + spellcheck)
2. Si cambió UI o navegación, actualizar el test en `tests/unit/` del mismo commit
3. No asumir que Vercel valida ortografía ni tests: **Actions es el gate**
4. Al pedir push: recordar dual push (`origin` + `mirror`)
