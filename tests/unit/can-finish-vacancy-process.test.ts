import { describe, expect, it } from "vitest"
import { canFinishVacancyProcess } from "@/lib/vacancies/can-finish-vacancy-process"

describe("canFinishVacancyProcess", () => {
  it("returns false when vacancy is missing or invalid", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: null,
        applicants: [],
        stages: [],
      })
    ).toBe(false)
  })

  it("returns true when an applicant is in a stage marked isHiredStage even if final is false", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { canFinishProcess: false },
        applicants: [{ id: "c1", applicationStage: "Contratado" }],
        stages: [
          { name: "Entrevista", final: false, isHiredStage: false },
          { name: "Contratado", final: false, isHiredStage: true },
        ],
      })
    ).toBe(true)
  })

  it("returns true when an applicant is in a stage marked final", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { canFinishProcess: false },
        applicants: [{ id: "c1", stageName: "  Rechazado  " }],
        stages: [{ name: "Rechazado", final: true, isHiredStage: false }],
      })
    ).toBe(true)
  })

  it("preserves backend canFinishProcess=true when there are no local kanban overrides", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { canFinishProcess: true },
        applicants: [{ id: "c1", applicationStage: "Entrevista" }],
        stages: [
          { name: "Entrevista", final: false, isHiredStage: false },
          { name: "Rechazado", final: true, isHiredStage: false },
        ],
      })
    ).toBe(true)
  })

  it("supports snake_case can_finish_process from backend as fallback", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { can_finish_process: true },
        applicants: [],
        stages: [],
      })
    ).toBe(true)
  })

  it("enables finishing immediately when a local override moves an applicant into a hired stage", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { canFinishProcess: false },
        applicants: [{ applicationId: "app-1", applicationStage: "Entrevista" }],
        stages: [
          { name: "Entrevista", final: false, isHiredStage: false },
          { name: "Contratado", final: false, isHiredStage: true },
        ],
        candidateStageOverrides: { "app-1": "Contratado" },
      })
    ).toBe(true)
  })

  it("disables finishing immediately when a local override moves the only eligible applicant out", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { canFinishProcess: true },
        applicants: [{ applicationId: "app-1", applicationStage: "Contratado" }],
        stages: [
          { name: "Entrevista", final: false, isHiredStage: false },
          { name: "Contratado", final: false, isHiredStage: true },
        ],
        candidateStageOverrides: { "app-1": "Entrevista" },
      })
    ).toBe(false)
  })

  it("returns false when neither backend nor local applicants qualify", () => {
    expect(
      canFinishVacancyProcess({
        vacancy: { canFinishProcess: false },
        applicants: [{ id: "c1", applicationStage: "Entrevista" }],
        stages: [
          { name: "Entrevista", final: false, isHiredStage: false },
          { name: "Contratado", final: false, isHiredStage: true },
        ],
      })
    ).toBe(false)
  })
})
