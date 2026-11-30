import type { UpdateAssessmentTestInput } from "@/lib/api/recruiter-assessments-tests"
import {
  ATTEMPTS_MAX,
  ATTEMPTS_MIN,
  DESCRIPTION_MAX,
  DURATION_MAX,
  DURATION_MIN,
  TITLE_MAX,
} from "@/lib/pruebas/evaluation-editor"
import { joinIpipInstructions, splitIpipInstructions } from "@/lib/pruebas/ipip"
import type { MockAssessmentTest, MockAssessmentVersion } from "@/lib/pruebas/types"

/** Only the fields an IPIP copy may change: never questions, sections or type. */
export interface IpipCopyForm {
  title: string
  description: string
  /** Editable intro; the official block is appended on save. */
  intro: string
  durationMinutes: number
  hasNoTimeLimit: boolean
  maxAttempts: number
}

export type IpipCopyFieldError =
  | "titleRequired"
  | "titleTooLong"
  | "descriptionTooLong"
  | "durationBelowMinimum"
  | "durationTooLong"
  | "attemptsInvalid"

export type IpipCopyFieldErrors = Partial<Record<IpipCopyFieldError, true>>

export function ipipMinimumDuration(
  test: Pick<MockAssessmentTest, "minimumDurationMinutes">,
): number {
  return Math.max(DURATION_MIN, test.minimumDurationMinutes ?? DURATION_MIN)
}

export function ipipCopyFormFromDetail(
  test: MockAssessmentTest,
  version: MockAssessmentVersion | null,
): IpipCopyForm {
  const official = test.ipipOfficialInstructions ?? ""
  const { intro } = splitIpipInstructions(version?.instructions ?? "", official)
  const minimum = ipipMinimumDuration(test)
  return {
    title: test.title,
    description: test.description,
    intro,
    durationMinutes: Math.max(minimum, version?.durationMinutes ?? minimum),
    hasNoTimeLimit: version?.hasNoTimeLimit === true,
    maxAttempts: version?.maxAttempts ?? ATTEMPTS_MIN,
  }
}

export function validateIpipCopyForm(
  form: IpipCopyForm,
  minimumDuration: number,
): IpipCopyFieldErrors {
  const errors: IpipCopyFieldErrors = {}
  const title = form.title.trim()
  if (!title) errors.titleRequired = true
  else if (title.length > TITLE_MAX) errors.titleTooLong = true
  if (form.description.trim().length > DESCRIPTION_MAX) {
    errors.descriptionTooLong = true
  }
  if (!form.hasNoTimeLimit) {
    if (!Number.isFinite(form.durationMinutes) || form.durationMinutes < minimumDuration) {
      errors.durationBelowMinimum = true
    } else if (form.durationMinutes > DURATION_MAX) {
      errors.durationTooLong = true
    }
  }
  if (
    !Number.isInteger(form.maxAttempts) ||
    form.maxAttempts < ATTEMPTS_MIN ||
    form.maxAttempts > ATTEMPTS_MAX
  ) {
    errors.attemptsInvalid = true
  }
  return errors
}

/** PATCH body for tests/{id}: no `kind`, `questions` or sections (409 ipip_locked). */
export function ipipCopyPatch(
  form: IpipCopyForm,
  officialInstructions: string,
): UpdateAssessmentTestInput {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    instructions: joinIpipInstructions(form.intro, officialInstructions),
    maxAttempts: form.maxAttempts,
    ...(form.hasNoTimeLimit
      ? { clearDurationMinutes: true }
      : { durationMinutes: form.durationMinutes }),
  }
}

export function ipipCopyFormsEqual(a: IpipCopyForm, b: IpipCopyForm): boolean {
  return (
    a.title === b.title &&
    a.description === b.description &&
    a.intro.trim() === b.intro.trim() &&
    a.hasNoTimeLimit === b.hasNoTimeLimit &&
    (a.hasNoTimeLimit || a.durationMinutes === b.durationMinutes) &&
    a.maxAttempts === b.maxAttempts
  )
}
