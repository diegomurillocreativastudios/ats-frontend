/**
 * ATS-PR-003 R-3: muestra "Nueva evaluación con IA" en la pantalla Pruebas de la vacante.
 * La generación real (ATS-PR-006) aún no existe, así que se apaga en producción: se enciende con
 * `NEXT_PUBLIC_SHOW_VACANCY_ASSESSMENT_WIZARD=true` y está activa por defecto en desarrollo.
 * "Pruebas", "Crear manualmente" e IPIP no dependen de este flag.
 */
export const SHOW_VACANCY_ASSESSMENT_WIZARD =
  process.env.NEXT_PUBLIC_SHOW_VACANCY_ASSESSMENT_WIZARD === "true" ||
  (process.env.NEXT_PUBLIC_SHOW_VACANCY_ASSESSMENT_WIZARD !== "false" && process.env.NODE_ENV !== "production")
