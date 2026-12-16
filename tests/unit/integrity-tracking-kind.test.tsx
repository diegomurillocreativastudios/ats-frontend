import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { useIntegrityTracking } from "@/components/candidato/assessments/use-integrity-tracking"
import { PublicAssessmentTake } from "@/components/candidato/assessments/public-assessment-take"
import * as publicApi from "@/lib/api/public-assessment-take"
import { normalizeAssessmentKind } from "@/lib/pruebas/assessment-kind"
import esMessages from "@/messages/es.json"

vi.mock("@/lib/api/public-assessment-take", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/public-assessment-take")>()
  return { ...actual, getPublicTake: vi.fn() }
})

type SentEvent = Record<string, unknown>

const fetchMock = vi.fn()

function sentEvents(): SentEvent[] {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith("/integrity-events"))
    .flatMap(([, init]) => (JSON.parse(String((init as RequestInit).body)) as { events: SentEvent[] }).events)
}

async function pasteInAnswer(isTechnical: boolean) {
  document.body.innerHTML =
    '<p id="q" data-integrity-zone="question">enunciado</p><textarea id="r" data-integrity-zone="answer"></textarea>'
  const hook = renderHook(() =>
    useIntegrityTracking({
      enabled: true,
      endpoint: "/api/assessments/take/tok/integrity-events",
      assignmentId: "as1",
      currentQuestionId: "q1",
      isTechnical,
    }),
  )
  const paste = new Event("paste", { bubbles: true })
  Object.defineProperty(paste, "clipboardData", { value: { getData: () => "Una interfaz define un contrato" } })
  document.getElementById("r")!.dispatchEvent(paste)
  await hook.result.current.flush()
  hook.unmount()
  return sentEvents().find((e) => e.type === "paste")
}

describe("T2799 fase 2: captura solo en técnicas", () => {
  beforeEach(() => {
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ token: "csrf" }), { status: 202, headers: { "content-type": "application/json" } }),
    )
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("técnica: el pegado en la respuesta lleva target, chars y extracto", async () => {
    expect(await pasteInAnswer(true)).toMatchObject({
      type: "paste",
      versionQuestionId: "q1",
      target: "answer",
      chars: 31,
      text: "Una interfaz define un contrato",
    })
  })

  it("psicométrica: el pegado queda como antes de la fase 2, sin texto ni campos nuevos", async () => {
    const event = await pasteInAnswer(false)
    expect(event).toMatchObject({ type: "paste", versionQuestionId: "q1" })
    expect(event).not.toHaveProperty("text")
    expect(event).not.toHaveProperty("target")
    expect(event).not.toHaveProperty("chars")
  })
})

describe("T2799 fase 2: tipo de prueba", () => {
  it("normaliza assessmentKind y descarta valores desconocidos", () => {
    expect(normalizeAssessmentKind("technical")).toBe("technical")
    expect(normalizeAssessmentKind("psychometric")).toBe("psychometric")
    expect(normalizeAssessmentKind("otro")).toBeNull()
    expect(normalizeAssessmentKind(undefined)).toBeNull()
  })

  it.each([
    ["technical", true],
    ["psychometric", false],
  ])("aviso al candidato con assessmentKind=%s: visible=%s", async (kind, visible) => {
    vi.stubGlobal("fetch", fetchMock)
    vi.mocked(publicApi.getPublicTake).mockResolvedValue(
      publicApi.normalizePublicTake({
        assignmentId: "as1",
        title: "Prueba",
        instructions: "Lee",
        durationMinutes: 30,
        expiresAtUtc: "2026-12-10T22:22:47Z",
        serverNowUtc: new Date().toISOString(),
        assignmentStatus: "Pending",
        sessionStatus: null,
        canAnswer: true,
        assessmentKind: kind,
        questions: [
          {
            versionQuestionId: "q1",
            sortOrder: 1,
            type: "SingleChoice",
            prompt: "Primera",
            options: [{ optionId: "a", label: "A", value: "1", sortOrder: 1 }],
          },
        ],
        answers: [],
      })!,
    )
    render(
      <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
        <PublicAssessmentTake token="tok" />
      </NextIntlClientProvider>,
    )
    await screen.findByText("Prueba")
    await waitFor(() => {
      const notice = screen.queryByTestId("integrity-notice")
      if (visible) {
        expect(notice).toHaveTextContent("Durante la prueba se registra la actividad")
      } else {
        expect(notice).toBeNull()
      }
    })
    vi.unstubAllGlobals()
    fireEvent.click(document.body)
  })
})
