import { formatTechnicalSheetSalaryExpectation } from "@/lib/technical-sheet/format-technical-sheet-salary"

/**
 * Reads `expectedSalaryUsd` from a vacancy match / applicant card payload.
 * Returns a display string like `$2,500 USD` only when the value is a finite number >= 0.
 * Otherwise returns `null` so the UI can show the explicit unset copy (not hide the line).
 */
export function readExpectedSalaryUsdDisplay(match: unknown): string | null {
  if (match == null || typeof match !== "object" || Array.isArray(match)) {
    return null
  }

  const record = match as Record<string, unknown>
  const raw = record.expectedSalaryUsd ?? record.ExpectedSalaryUsd
  if (raw == null || raw === "") return null

  const amount = typeof raw === "number" ? raw : Number(raw)
  if (!Number.isFinite(amount) || amount < 0) return null

  const formatted = formatTechnicalSheetSalaryExpectation(amount)
  return formatted === "" ? null : formatted
}
