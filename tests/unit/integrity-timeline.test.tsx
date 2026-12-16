import { afterEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { IntegrityTimelineToggle } from "@/components/pruebas/results/integrity-timeline"
import * as results from "@/lib/api/recruiter-assessments-results"
import { classifyIntegrityTimelineError } from "@/lib/api/recruiter-assessments-results"
import {
  normalizeIntegrityTimeline,
  pastedSharePercent,
} from "@/lib/pruebas/integrity-timeline"
import esMessages from "@/messages/es.json"

const RAW = {
  assignmentId: "a1",
  sessionId: "s1",
  attemptNumber: 2,
  level: "high",
  questions: [
    {
      versionQuestionId: "q2",
      order: 2,
      prompt: "Sin señales",
      pastedShareOfAnswer: 0,
      events: [],
    },
    {
      versionQuestionId: "q1",
      order: 1,
      prompt: "Línea 1\nLínea 2",
      pastedShareOfAnswer: 0.6,
      events: [
        { type: "paste", atUtc: "2026-12-04T10:32:30Z", target: "answer", chars: 240, excerpt: "Una interfaz define" },
        { type: "away", atUtc: "2026-12-04T10:32:10Z", durationSeconds: 10 },
        { type: "away", atUtc: "2026-12-04T10:40:00Z", durationSeconds: null },
        { type: "copy", atUtc: "2026-12-04T10:32:20Z", source: "question", chars: 85 },
        { type: "desconocido", atUtc: "2026-12-04T10:32:20Z" },
      ],
    },
  ],
  outsideQuestions: [{ type: "device_changed", atUtc: "2026-12-04T10:50:00Z" }],
}

function renderEs(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

afterEach(() => vi.restoreAllMocks())

describe("T2799 línea de tiempo: normalización", () => {
  it("ordena preguntas por order y señales por hora, y descarta tipos desconocidos", () => {
    const timeline = normalizeIntegrityTimeline(RAW)!
    expect(timeline.questions.map((q) => q.order)).toEqual([1, 2])
    expect(timeline.questions[0].events.map((e) => e.type)).toEqual(["away", "copy", "paste", "away"])
    expect(timeline.level).toBe("high")
  })

  it("rechaza respuestas inválidas y acota el porcentaje", () => {
    expect(normalizeIntegrityTimeline(null)).toBeNull()
    expect(normalizeIntegrityTimeline({ assignmentId: "a" })).toBeNull()
    expect(pastedSharePercent(0)).toBe(0)
    expect(pastedSharePercent(0.004)).toBe(1)
    expect(pastedSharePercent(0.6)).toBe(60)
    expect(pastedSharePercent(3)).toBe(100)
  })
})

describe("T2799 línea de tiempo: pantalla", () => {
  it("abre al pulsar, pide el intento visto y muestra textos, extracto, % y Generales", async () => {
    const spy = vi.spyOn(results, "fetchIntegrityTimeline").mockResolvedValue(normalizeIntegrityTimeline(RAW)!)
    renderEs(<IntegrityTimelineToggle assignmentId="a1" sessionId="s1" />)
    const button = screen.getByRole("button", { name: "Ver detalle" })
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(spy).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")

    const questions = await screen.findAllByTestId("integrity-timeline-question")
    expect(spy).toHaveBeenCalledWith("a1", "s1")
    expect(within(questions[0]).getByText("Pregunta 1")).toBeInTheDocument()
    expect(within(questions[0]).getByText("Salió de la prueba 10 s")).toBeInTheDocument()
    expect(within(questions[0]).getByText("Salió de la prueba y no volvió")).toBeInTheDocument()
    expect(within(questions[0]).getByText("Copió 85 caracteres del enunciado")).toBeInTheDocument()
    expect(within(questions[0]).getByText("Pegó 240 caracteres en su respuesta")).toBeInTheDocument()
    expect(within(questions[0]).getByText("Una interfaz define")).toBeInTheDocument()
    expect(within(questions[0]).getByTestId("integrity-timeline-share")).toHaveTextContent(
      "El 60 % de su respuesta final coincide con lo que pegó",
    )
    expect(within(questions[1]).getByText("Sin señales", { selector: "p.text-muted-foreground:last-child" })).toBeInTheDocument()
    expect(within(screen.getByTestId("integrity-timeline-general")).getByText("Continuó desde otro dispositivo")).toBeInTheDocument()
  })

  it("distingue 404 y 409 (sin reintento) de otros errores (con reintento)", async () => {
    const spy = vi
      .spyOn(results, "fetchIntegrityTimeline")
      .mockRejectedValueOnce({ status: 404 })
      .mockRejectedValueOnce({ status: 500 })
    const { unmount } = renderEs(<IntegrityTimelineToggle assignmentId="a1" sessionId="s1" />)
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }))
    expect(await screen.findByText("No se encontró el intento o no tienes acceso.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
    unmount()

    renderEs(<IntegrityTimelineToggle assignmentId="a1" sessionId="s1" />)
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }))
    expect(await screen.findByText("No se pudo cargar la línea de tiempo.")).toBeInTheDocument()
    spy.mockResolvedValueOnce(normalizeIntegrityTimeline(RAW)!)
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await waitFor(() => expect(screen.getAllByTestId("integrity-timeline-question")).toHaveLength(2))
  })
})

describe("T2799 línea de tiempo: errores", () => {
  it("clasifica 404, 409 (solo técnicas) y el resto", () => {
    expect(classifyIntegrityTimelineError({ status: 404 })).toBe("not_found")
    expect(classifyIntegrityTimelineError({ status: 409 })).toBe("technical_only")
    expect(classifyIntegrityTimelineError({ status: 500 })).toBe("generic")
    expect(classifyIntegrityTimelineError(new Error("x"))).toBe("generic")
  })
})
