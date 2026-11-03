export type ProofreadNoticeKind = "quota" | "unavailable" | "partial"

const PROOFREAD_NOTICE_FALLBACKS: Record<ProofreadNoticeKind, string> = {
  quota:
    "Se alcanzó el cupo diario de corrección. Se muestra el texto actual del perfil.",
  unavailable:
    "No se pudo completar la corrección automática. Se muestra el texto con formato básico.",
  partial:
    "Algunos textos no se pudieron corregir y se muestran como estaban.",
}

/**
 * Resolves a proofread notice via next-intl `t`, falling back to a fixed Spanish
 * string if the message is missing or `t` throws (MISSING_MESSAGE).
 */
export function resolveProofreadNotice(
  t: (key: string) => string,
  kind: ProofreadNoticeKind
): string {
  try {
    const resolved = t(`proofread.${kind}`)
    if (
      typeof resolved === "string" &&
      resolved.trim() !== "" &&
      !resolved.includes("RecruiterPortal.technicalSheet.proofread")
    ) {
      return resolved
    }
  } catch {
    /* fall through */
  }
  return PROOFREAD_NOTICE_FALLBACKS[kind]
}

export function isAbortError(err: unknown): boolean {
  if (err == null || typeof err !== "object") return false
  const name = "name" in err ? String((err as { name?: unknown }).name ?? "") : ""
  if (name === "AbortError") return true
  if (typeof DOMException !== "undefined" && err instanceof DOMException) {
    return err.name === "AbortError"
  }
  return false
}
