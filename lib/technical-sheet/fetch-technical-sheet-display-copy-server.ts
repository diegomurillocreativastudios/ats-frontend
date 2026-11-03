import {
  applyNormalizedOnlyTitleCase,
  applyTechnicalSheetDisplayCopyFields,
  parseTechnicalSheetDisplayCopyResponse,
  type TechnicalSheetDisplayCopyResponse,
} from "@/lib/technical-sheet/apply-technical-sheet-display-copy"
import type { TechnicalSheetPayload } from "@/lib/api/technical-sheet"
import { buildTechnicalSheetDisplayCopyPath } from "@/lib/api/technical-sheet"

export type DisplayCopyServerOutcome =
  | { kind: "ok"; copy: TechnicalSheetDisplayCopyResponse }
  | { kind: "soft_fail"; status: number }
  | { kind: "hard_fail"; status: number; message: string }

/**
 * Server-side POST display-copy with Bearer. Soft-fails on 429 / 5xx / network;
 * hard-fails on 403 / 404 so the PDF route can stop.
 */
export async function fetchTechnicalSheetDisplayCopyForServer(input: {
  baseUrl: string
  candidateProfileId: string
  accessToken: string
}): Promise<DisplayCopyServerOutcome> {
  const path = buildTechnicalSheetDisplayCopyPath(input.candidateProfileId)
  try {
    const res = await fetch(`${input.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    })
    const raw = await res.json().catch(() => null)
    if (res.ok) {
      const parsed = parseTechnicalSheetDisplayCopyResponse(raw)
      if (!parsed) return { kind: "soft_fail", status: 502 }
      return { kind: "ok", copy: parsed }
    }
    if (res.status === 403 || res.status === 404) {
      const message =
        typeof raw === "string"
          ? raw
          : raw != null && typeof raw === "object" && "message" in (raw as object)
            ? String((raw as { message?: unknown }).message ?? "")
            : ""
      return {
        kind: "hard_fail",
        status: res.status,
        message: message || (res.status === 403 ? "Forbidden" : "Not found"),
      }
    }
    return { kind: "soft_fail", status: res.status }
  } catch {
    return { kind: "soft_fail", status: 0 }
  }
}

/**
 * Applies display-copy onto a profile-built payload (fields overlay).
 * For vacancy JSON payloads, only `normalized_only` title-case is applied.
 */
export function applyDisplayCopyToProfileSheetPayload(
  payload: TechnicalSheetPayload,
  copy: TechnicalSheetDisplayCopyResponse
): TechnicalSheetPayload {
  if (copy.status === "normalized_only") {
    const withFields = applyTechnicalSheetDisplayCopyFields(payload, copy.fields)
    return applyNormalizedOnlyTitleCase(withFields)
  }
  if (
    copy.status === "cached" ||
    copy.status === "applied" ||
    copy.status === "partial"
  ) {
    return applyTechnicalSheetDisplayCopyFields(payload, copy.fields)
  }
  return payload
}

export function applyDisplayCopyToVacancySheetPayload(
  payload: TechnicalSheetPayload,
  copy: TechnicalSheetDisplayCopyResponse
): TechnicalSheetPayload {
  if (copy.status === "normalized_only") {
    return applyNormalizedOnlyTitleCase(payload)
  }
  return payload
}

/** Soft-fail fallback (429 / network): title-case labels only. */
export function applySoftFailDisplayCopyFallback(
  payload: TechnicalSheetPayload
): TechnicalSheetPayload {
  return applyNormalizedOnlyTitleCase(payload)
}
