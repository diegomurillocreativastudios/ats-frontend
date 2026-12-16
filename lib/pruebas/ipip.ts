import type { MockAssessmentTest } from "@/lib/pruebas/types"

/** Backend joins the editable intro and the official block with exactly this. */
export const IPIP_INSTRUCTIONS_SEPARATOR = "\n\n"

export interface IpipInstructionsParts {
  intro: string
  official: string
}

/** One of the 8 official IPIP forms in the catalog: never editable. */
export function isIpipCatalogTemplate(
  test: Pick<MockAssessmentTest, "catalogFormCode">,
): boolean {
  return test.catalogFormCode != null && test.catalogFormCode !== ""
}

/** Company copy of an IPIP form: questions, sections and type stay fixed. */
export function isIpipLockedCopy(
  test: Pick<MockAssessmentTest, "isContentLocked">,
): boolean {
  return test.isContentLocked === true
}

/**
 * Splits stored instructions into the editable intro and the official block.
 * The backend stores `intro + "\n\n" + official`, or only `official`.
 */
export function splitIpipInstructions(
  stored: string,
  official: string,
): IpipInstructionsParts {
  if (!official) return { intro: stored.trim(), official: "" }
  if (stored === official) return { intro: "", official }
  const joinedSuffix = `${IPIP_INSTRUCTIONS_SEPARATOR}${official}`
  if (stored.endsWith(joinedSuffix)) {
    return { intro: stored.slice(0, -joinedSuffix.length).trim(), official }
  }
  if (stored.endsWith(official)) {
    return { intro: stored.slice(0, -official.length).trim(), official }
  }
  // Official text placed elsewhere (older data): keep whatever is not official.
  const index = stored.indexOf(official)
  if (index >= 0) {
    const rest = `${stored.slice(0, index)}${stored.slice(index + official.length)}`
    return { intro: rest.trim(), official }
  }
  return { intro: stored.trim(), official }
}

/** Always `intro.trim() + "\n\n" + official`; only the official block when empty. */
export function joinIpipInstructions(intro: string, official: string): string {
  const trimmed = intro.trim()
  if (!official) return trimmed
  return trimmed ? `${trimmed}${IPIP_INSTRUCTIONS_SEPARATOR}${official}` : official
}
