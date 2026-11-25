/**
 * Postulaciones retiradas por el candidato, vistas desde el Portal RRHH.
 *
 * Fuente: `GET /api/recruiter/vacancies/{id}/applications` → `statusKey` y
 * `withdrawnAtUtc`. Solo ese endpoint los trae (no la ficha `candidates/{id}`).
 * No se deduce nada del nombre del estado (`statusLabel`), que es configurable.
 */

export const APPLICATION_WITHDRAWN_ERROR_CODE = "APPLICATION_WITHDRAWN"

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readString(
  row: Record<string, unknown> | null,
  keys: string[]
): string | null {
  if (!row) return null
  for (const key of keys) {
    const value = row[key]
    if (typeof value === "string" && value.trim() !== "") return value.trim()
  }
  return null
}

export function isApplicationWithdrawn(match: unknown): boolean {
  const key = readString(asRecord(match), ["statusKey", "StatusKey", "status_key"])
  return key?.toLowerCase() === "withdrawn"
}

/** ISO del retiro, o `null` si no viene o no es una fecha válida. */
export function readWithdrawnAtUtc(match: unknown): string | null {
  const raw = readString(asRecord(match), [
    "withdrawnAtUtc",
    "WithdrawnAtUtc",
    "withdrawn_at_utc",
  ])
  if (!raw) return null
  return Number.isNaN(new Date(raw).getTime()) ? null : raw
}

/** `true` si el error HTTP es el 409 `{ code: "APPLICATION_WITHDRAWN" }`. */
export function isApplicationWithdrawnError(err: unknown): boolean {
  const e = asRecord(err)
  if (!e) return false
  const code =
    readString(asRecord(e.body), ["code", "Code"]) ?? readString(e, ["code"])
  return code?.toUpperCase() === APPLICATION_WITHDRAWN_ERROR_CODE
}

/** `message` del body tal cual lo envía el backend (sin concatenar `detail`). */
export function readApplicationWithdrawnMessage(err: unknown): string | null {
  const e = asRecord(err)
  return readString(asRecord(e?.body), ["message", "Message"])
}
