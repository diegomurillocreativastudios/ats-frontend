/**
 * A vacancy is "closed for AI" when the backend refuses to call the AI
 * (match, rematch, search-candidates) to avoid spending tokens.
 *
 * `status === "closed"` is needed on its own: a vacancy can be set to "Closed"
 * by editing it (without `readOnly`), and the backend blocks it all the same.
 * "Draft" is intentionally NOT closed.
 */
export function isVacancyClosedForAi(vacancy: unknown): boolean {
  if (vacancy == null || typeof vacancy !== "object") return false
  const v = vacancy as Record<string, unknown>

  if (v.readOnly === true || v.read_only === true) return true
  if (v.isVacancyDone === true || v.is_vacancy_done === true) return true

  const isActive = v.isActive ?? v.is_active
  if (isActive === false) return true

  const status = v.status
  const statusName =
    typeof status === "string"
      ? status
      : status != null && typeof status === "object"
        ? (status as Record<string, unknown>).name
        : null
  return typeof statusName === "string" && statusName.trim().toLowerCase() === "closed"
}
