---
trigger: glob
globs: "tests/e2e/**/*.{ts,tsx}, playwright.config.ts"
description: Convenciones Playwright E2E del ATS (auth, plantillas, locators). Solo al tocar tests/e2e o playwright.config.
---

# Playwright — E2E Applicant Tracking System

## Alcance actual

- Specs en `tests/e2e/`: auth (`auth.spec.ts`) y plantillas admin (`templates.spec.ts`).
- CI: `e2e.yml` — fail-closed sin `E2E_API_URL`, `E2E_DEMO_EMAIL`, `E2E_DEMO_PASSWORD`.
- No ampliar cobertura a todos los portales sin pedirlo.

## Locators

- Preferir `getByRole`, `getByLabel`, `getByText`, `getByTestId` cuando exista `data-testid`.
- Evitar `page.locator` con selectores CSS frágiles.
- Reutilizar helpers de `tests/e2e/helpers/` (`auth.ts`, etc.).

## Estabilidad

- Aserciones web-first (`toBeVisible`, `toHaveURL`). Sin timeouts fijos arbitrarios.
- Fixtures `test` / `page` / `expect`. Setup limpio por test (`beforeEach` si hace falta).
- En CI hay retries; en local, fallos deben ser reproducibles.

## Verificación

- Local: `npm run test:e2e` con backend y credenciales de demo configuradas.
- Unit tests van por Vitest (`npm test` / `npm run qa`), no por esta rule.
