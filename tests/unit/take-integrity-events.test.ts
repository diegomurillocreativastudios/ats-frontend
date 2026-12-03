import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  INTEGRITY_BATCH_MAX,
  candidateIntegrityEndpoint,
  createIntegrityQueue,
  integrityChannelName,
  publicIntegrityEndpoint,
  type IntegrityEvent,
} from "@/lib/candidato/integrity-events"
import {
  TAKE_DEVICE_STORAGE_KEY,
  getTakeDeviceId,
  takeDeviceHeaders,
} from "@/lib/candidato/take-device"

describe("T2799 cola de señales de integridad", () => {
  it("envía en lotes de máximo 50 y sella la hora", async () => {
    const send = vi.fn(async (_events: IntegrityEvent[]) => {})
    const queue = createIntegrityQueue(send)
    for (let i = 0; i < 120; i++) queue.push({ type: "copy", versionQuestionId: "q1" })
    await queue.flush()
    expect(send.mock.calls.map((c) => c[0].length)).toEqual([INTEGRITY_BATCH_MAX, INTEGRITY_BATCH_MAX, 20])
    expect(send.mock.calls[0][0][0].occurredAtUtc).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(queue.size()).toBe(0)
  })

  it("descarta el lote que falla y sigue con los demás", async () => {
    const send = vi
      .fn<(events: IntegrityEvent[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error("red"))
      .mockResolvedValue(undefined)
    const queue = createIntegrityQueue(send)
    for (let i = 0; i < 60; i++) queue.push({ type: "tab_hidden" })
    await expect(queue.flush()).resolves.toBeUndefined()
    expect(send).toHaveBeenCalledTimes(2)
    expect(queue.size()).toBe(0)
  })

  it("no envía nada si la cola está vacía y pasa keepalive al sender", async () => {
    const send = vi.fn(async () => {})
    const queue = createIntegrityQueue(send)
    await queue.flush()
    expect(send).not.toHaveBeenCalled()
    queue.push({ type: "paste" })
    await queue.flush({ keepalive: true })
    expect(send).toHaveBeenCalledWith(expect.any(Array), { keepalive: true })
  })

  it("las rutas son las del contrato y el canal usa el assignmentId", () => {
    expect(publicIntegrityEndpoint("a/b")).toBe("/api/assessments/take/a%2Fb/integrity-events")
    expect(candidateIntegrityEndpoint("as1")).toBe(
      "/api/candidate/assessments/assignments/as1/integrity-events",
    )
    expect(integrityChannelName("as1")).toBe("take-as1")
  })
})

describe("T2799 id de dispositivo", () => {
  beforeEach(() => window.localStorage.clear())

  it("crea un id, lo guarda y lo reutiliza", () => {
    const first = getTakeDeviceId()
    expect(first).toBeTruthy()
    expect(window.localStorage.getItem(TAKE_DEVICE_STORAGE_KEY)).toBe(first)
    expect(getTakeDeviceId()).toBe(first)
    expect(takeDeviceHeaders()).toEqual({ "X-Take-Device": first })
  })

  it("sin almacenamiento no manda el header", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado")
    })
    expect(getTakeDeviceId()).toBeNull()
    expect(takeDeviceHeaders()).toEqual({})
    spy.mockRestore()
  })
})
