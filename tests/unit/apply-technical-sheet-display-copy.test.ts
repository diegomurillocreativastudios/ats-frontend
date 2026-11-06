import { describe, expect, it } from "vitest"
import type { TechnicalSheetPayload } from "@/lib/api/technical-sheet"
import {
  applyNormalizedOnlyTitleCase,
  applyTechnicalSheetDisplayCopyFields,
  mapDisplayCopyFieldIdToPayloadPath,
  titleCaseDisplayLabel,
} from "@/lib/technical-sheet/apply-technical-sheet-display-copy"

describe("mapDisplayCopyFieldIdToPayloadPath", () => {
  it("maps summary to profileSummary and workMode / desiredCity under candidate", () => {
    expect(mapDisplayCopyFieldIdToPayloadPath("candidate.summary")).toBe(
      "candidate.profileSummary"
    )
    expect(mapDisplayCopyFieldIdToPayloadPath("workMode")).toBe("candidate.workMode")
    expect(mapDisplayCopyFieldIdToPayloadPath("desiredCity")).toBe("candidate.desiredCity")
    expect(mapDisplayCopyFieldIdToPayloadPath("candidate.firstName")).toBe(
      "candidate.firstName"
    )
  })
})

describe("applyTechnicalSheetDisplayCopyFields", () => {
  it("writes candidate.summary onto profileSummary", () => {
    const payload: TechnicalSheetPayload = {
      candidate: {
        firstName: "DIEGO",
        lastName: "MURILLO",
        profileSummary: "raw",
        address: "San Salvador, El Salvador",
      },
    }
    const next = applyTechnicalSheetDisplayCopyFields(payload, [
      { id: "candidate.summary", text: "Ingeniero backend con experiencia." },
      { id: "candidate.firstName", text: "Diego" },
      { id: "desiredCity", text: "Antiguo Cuscatlán" },
    ])
    const candidate = next.candidate as Record<string, unknown>
    expect(candidate.profileSummary).toBe("Ingeniero backend con experiencia.")
    expect(candidate.firstName).toBe("Diego")
    expect(candidate.desiredCity).toBe("Antiguo Cuscatlán")
    expect(candidate.address).toBe("San Salvador, El Salvador")
    expect(payload.candidate).toMatchObject({ profileSummary: "raw", firstName: "DIEGO" })
  })

  it("writes workExperience[0].company onto that index", () => {
    const payload: TechnicalSheetPayload = {
      candidate: {
        workExperience: [
          { company: "ACME CORP", role: "DEV", description: "Led teams." },
          { company: "Other", role: "QA" },
        ],
      },
    }
    const next = applyTechnicalSheetDisplayCopyFields(payload, [
      { id: "candidate.workExperience[0].company", text: "Acme Corp" },
      { id: "candidate.workExperience[0].role", text: "Developer" },
    ])
    const work = (next.candidate as Record<string, unknown>).workExperience as Record<
      string,
      unknown
    >[]
    expect(work[0].company).toBe("Acme Corp")
    expect(work[0].role).toBe("Developer")
    expect(work[1].company).toBe("Other")
    const original = (payload.candidate as Record<string, unknown>).workExperience as Record<
      string,
      unknown
    >[]
    expect(original[0].company).toBe("ACME CORP")
  })

  it("keeps skills and technicalSkills in sync when they share the same list", () => {
    const skills = ["REACT", "TYPESCRIPT"]
    const payload: TechnicalSheetPayload = {
      candidate: {
        skills,
        technicalSkills: skills,
      },
    }
    const next = applyTechnicalSheetDisplayCopyFields(payload, [
      { id: "candidate.skills[0]", text: "React" },
    ])
    const candidate = next.candidate as Record<string, unknown>
    expect(candidate.skills).toEqual(["React", "TYPESCRIPT"])
    expect(candidate.technicalSkills).toEqual(["React", "TYPESCRIPT"])
    expect(candidate.skills).toBe(candidate.technicalSkills)
  })
})

describe("titleCaseDisplayLabel / applyNormalizedOnlyTitleCase", () => {
  it("title-cases names and keeps short acronyms", () => {
    expect(titleCaseDisplayLabel("DIEGO ENRIQUE MURILLO")).toBe("Diego Enrique Murillo")
    expect(titleCaseDisplayLabel("DIEGO DE LA CRUZ")).toBe("Diego de la CRUZ")
    expect(titleCaseDisplayLabel("DESARROLLADOR SQL")).toBe("Desarrollador SQL")
    expect(titleCaseDisplayLabel("UCA")).toBe("UCA")
  })

  it("title-cases labels without rewriting prose", () => {
    const payload: TechnicalSheetPayload = {
      candidate: {
        firstName: "DIEGO",
        lastName: "MURILLO",
        company: "ACME",
        profileSummary: "ingeniero backend con experiencia en APIs.",
        workExperience: [
          {
            company: "ACME CORPORATION",
            role: "SENIOR DEVELOPER",
            description: "lideré equipos. mantuve servicios.",
          },
        ],
      },
    }
    const next = applyNormalizedOnlyTitleCase(payload)
    const candidate = next.candidate as Record<string, unknown>
    expect(candidate.firstName).toBe("Diego")
    expect(candidate.lastName).toBe("Murillo")
    expect(candidate.profileSummary).toBe("ingeniero backend con experiencia en APIs.")
    const work = candidate.workExperience as Record<string, unknown>[]
    expect(work[0].company).toBe("ACME Corporation")
    expect(work[0].role).toBe("Senior Developer")
    expect(work[0].description).toBe("lideré equipos. mantuve servicios.")
  })
})
