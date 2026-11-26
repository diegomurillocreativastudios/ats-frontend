---
name: ApplicanTree (ATS Frontend)
description: Sistema de diseño operativo para el ATS SaaS de ApplicanTree (portales RRHH, Pruebas, Admin y Candidato).
colors:
  green-primary: "#6EB940"
  green-light: "#549E3C"
  green-medium: "#438C39"
  green-dark: "#337C37"
  green-deep: "#256D35"
  background: "#F4F7F2"
  surface-arena: "#E8F5E0"
  surface-soft: "#D4EDCC"
  text-gray: "#57585B"
  muted-foreground: "#75767A"
  white: "#FFFFFF"
  destructive: "#DC2626"
typography:
  display:
    fontFamily: "Manrope, Inter, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  serif:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  md: "0.375rem"
  lg: "0.5rem"
  xl: "0.75rem"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.green-primary}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
  button-outline:
    backgroundColor: "{colors.white}"
    textColor: "{colors.text-gray}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
---

## Overview

ApplicanTree es un ATS SaaS orientado a reclutadores de agencia, equipos de RRHH y candidatos en LatAm y España. La interfaz prioriza claridad operativa, densidad equilibrada en portales y decisiones explicables sin jerga técnica ni ornamentos de IA.

## Colors

- **Acción primaria**: `--color-green-primary` (`#6EB940`), hover `--color-green-light` (`#549E3C`), texto activo `--color-green-deep` (`#256D35`).
- **Superficies**: fondo de página `--background` (`#F4F7F2`), tarjetas blancas (`#FFFFFF` o `--card: rgba(255,255,255,0.72)`), selección y chips `--ats-arena` (`#E8F5E0`).
- **Texto**: `--foreground` / `--color-text-gray` (`#57585B`), secundario `--muted-foreground` (`#75767A`).
- **Errores**: `--destructive` (`#DC2626`).
- **Nota técnica**: los alias heredados `--vo-purple*` apuntan a la escala verde en `app/globals.css`.

## Typography

- **UI / cuerpo**: `Inter` (`--font-sans`).
- **Títulos y marca**: `Manrope` (`--font-display`, `--font-brand`).
- **Editorial**: `Fraunces` (`--font-serif`).
- Cifras de pesos y porcentajes usan `tabular-nums`.

## Layout

- **Portales**: navegación lateral fija en escritorio y cajón móvil bajo `lg`, sobre fondo `#F4F7F2`.
- **Wizard "La vacante al lado"**: cabecera con migas e indicador horizontal de 5 pasos; debajo, columna izquierda de solo lectura (`xl:w-[300px]`, colapsable bajo `1280px`) y tarjeta del paso actual a la derecha; barra inferior fija con estado de guardado a la izquierda y `Atrás` / `Siguiente` a la derecha.
- **Responsivo**: sin scroll horizontal a `375px` (`min-w-0`, `break-words` en títulos largos y etiquetas de campo apiladas bajo `sm`).

## Elevation & Depth

- Superficies planas con bordes `border-border` (`#E8F5E0`) o hairlines `rgba(87, 88, 91, 0.10)`. Sin sombras pesadas ni brillos.

## Shapes

- Botones e inputs: `rounded-md`.
- Tarjetas y listas: `rounded-xl` con divisores `divide-y divide-border`.
- Badges de estado y chips: `rounded-full`.

## Components

- Reutilizar `Button`, `Input`, `Modal`, `Snackbar`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `LoadingSkeleton` y `StepIndicator` (`components/pruebas/shared/step-indicator.tsx`).
- Botones de cabecera en acciones múltiples usan `whitespace-nowrap` para evitar partición de texto en escritorio.

## Do's and Don'ts

- **Sí**: mostrar siempre de dónde vienen los datos precargados (`· de los requisitos`, ficha `Desde la vacante`) y anunciar errores junto al campo con `aria-live`.
- **No**: usar degradados morados, brillos o iconografía "mágica" de IA, ni inventar tokens hex fuera de `app/globals.css`.
