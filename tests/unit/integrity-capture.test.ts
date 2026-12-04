import { describe, expect, it } from "vitest"

import {
  INTEGRITY_PASTE_TEXT_MAX,
  describePaste,
  describeSelection,
  zoneOf,
} from "@/lib/candidato/integrity-clipboard"
import { INTEGRITY_BATCH_MAX_CHARS, createIntegrityQueue } from "@/lib/candidato/integrity-events"

describe("T2799 captura: zonas, copiar/pegar y lotes", () => {
  it("clasifica la zona por data-integrity-zone", () => {
    document.body.innerHTML =
      '<p data-integrity-zone="question"><span id="a">enunciado</span></p><textarea id="r" data-integrity-zone="answer"></textarea><i id="o"></i>'
    expect(zoneOf(document.getElementById("a"))).toBe("question")
    expect(zoneOf(document.getElementById("r"))).toBe("answer")
    expect(zoneOf(document.getElementById("o"))).toBe("other")
  })

  it("copy dentro del textarea mide la selección y la marca como answer", () => {
    document.body.innerHTML = '<textarea id="r" data-integrity-zone="answer">hola mundo</textarea>'
    const area = document.getElementById("r") as HTMLTextAreaElement
    area.focus()
    area.setSelectionRange(0, 4)
    expect(describeSelection(document)).toEqual({ source: "answer", chars: 4 })
  })

  it("paste en la respuesta manda extracto recortado y chars reales; fuera no manda texto", () => {
    document.body.innerHTML = '<textarea id="r" data-integrity-zone="answer"></textarea><div id="o"></div>'
    const long = "x".repeat(INTEGRITY_PASTE_TEXT_MAX + 500)
    const make = (id: string) =>
      ({ target: document.getElementById(id), clipboardData: { getData: () => long } }) as unknown as ClipboardEvent
    const inAnswer = describePaste(make("r"))
    expect(inAnswer.target).toBe("answer")
    expect(inAnswer.chars).toBe(long.length)
    expect(inAnswer.text).toHaveLength(INTEGRITY_PASTE_TEXT_MAX)
    const outside = describePaste(make("o"))
    expect(outside).toEqual({ target: "other", chars: long.length })
  })

  it("parte los lotes por tamaño para no pasar el tope de keepalive", async () => {
    const sent: number[] = []
    const queue = createIntegrityQueue(async (events) => {
      sent.push(events.length)
    })
    for (let i = 0; i < 50; i++) {
      queue.push({ type: "paste", target: "answer", chars: 1000, text: "y".repeat(INTEGRITY_PASTE_TEXT_MAX) })
    }
    await queue.flush()
    expect(sent.reduce((a, b) => a + b, 0)).toBe(50)
    expect(sent.length).toBeGreaterThan(1)
    expect(Math.max(...sent) * INTEGRITY_PASTE_TEXT_MAX).toBeLessThanOrEqual(INTEGRITY_BATCH_MAX_CHARS)
  })
})
