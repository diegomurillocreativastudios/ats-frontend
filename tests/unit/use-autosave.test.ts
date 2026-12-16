import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useAutosave, type AutosavePending } from "@/components/candidato/assessments/use-autosave"
import {
  AUTOSAVE_DEBOUNCE_MS,
  AUTOSAVE_MAX_WAIT_MS,
  backoffDelayMs,
} from "@/lib/candidato/autosave"

function netError() {
  return new TypeError("Failed to fetch")
}

function httpError(status: number, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(`HTTP ${status}`), { status, ...extra })
}

type SaveFn = (pending: AutosavePending[], signal: AbortSignal) => Promise<string[]>

type BusinessFn = () => "close" | { reject: string[] }

function setup(save: SaveFn, onBusinessError: BusinessFn = vi.fn<BusinessFn>(() => "close")) {
  return renderHook(() => useAutosave({ save, onBusinessError, enabled: true }))
}

let online = true

beforeEach(() => {
  vi.useFakeTimers()
  online = true
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("T2853 useAutosave", () => {
  it("CA1_SavesAfterDebounce_Once", async () => {
    const save = vi.fn<SaveFn>(async (p) => p.map((x) => x.id))
    const { result } = setup(save)

    act(() => {
      result.current.markChanged("q1", "a", undefined)
      result.current.markChanged("q1", "b", undefined)
    })
    expect(result.current.pendingCount).toBe(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS - 1)
    })
    expect(save).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })

    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0]).toEqual([{ id: "q1", value: "b" }])
    expect(result.current.pendingCount).toBe(0)
    expect(result.current.status).toBe("saved")
  })

  it("CA1_RevertingToConfirmedRemovesPending", async () => {
    const save = vi.fn<SaveFn>(async (p) => p.map((x) => x.id))
    const { result } = setup(save)

    act(() => {
      result.current.markChanged("q1", "b", "a")
      result.current.markChanged("q1", "a", "a")
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS * 2)
    })

    expect(save).not.toHaveBeenCalled()
    expect(result.current.pendingCount).toBe(0)
  })

  it("CA2_SavesByMaxWaitWhileTyping", async () => {
    const save = vi.fn<SaveFn>(async (p) => p.map((x) => x.id))
    const { result } = setup(save)

    // Escribe sin pausas de 1,5 s durante más de 10 s.
    for (let t = 0; t <= AUTOSAVE_MAX_WAIT_MS; t += 1000) {
      act(() => result.current.markChanged("q1", `texto ${t}`, undefined))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000)
      })
    }

    expect(save).toHaveBeenCalled()
  })

  it("CA4_OneRequestInFlight_SendsLatestValue", async () => {
    let release!: () => void
    const save = vi.fn<SaveFn>(
      (p) =>
        new Promise((resolve) => {
          release = () => resolve(p.map((x) => x.id))
        }),
    )
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "a", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    expect(save).toHaveBeenCalledTimes(1)

    act(() => result.current.markChanged("q2", "x", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    expect(save).toHaveBeenCalledTimes(1) // no hay dos en paralelo

    await act(async () => {
      release()
      await vi.advanceTimersByTimeAsync(0)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1][0]).toEqual([{ id: "q2", value: "x" }])
  })

  it("CA4_StaleResponseDoesNotConfirmChangedQuestion", async () => {
    let release!: () => void
    const save = vi.fn<SaveFn>(
      (p) =>
        new Promise((resolve) => {
          release = () => resolve(p.map((x) => x.id))
        }),
    )
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "viejo", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    act(() => result.current.markChanged("q1", "nuevo", undefined))
    await act(async () => {
      release()
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(result.current.pendingCount).toBe(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    await act(async () => {
      release()
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(save.mock.calls[1][0]).toEqual([{ id: "q1", value: "nuevo" }])
    expect(result.current.pendingCount).toBe(0)
  })

  it("CA6_BackoffSequenceThen30s", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map((n) => backoffDelayMs(n))).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000,
    ])
  })

  it("CA6_RespectsRetryAfterOn429", async () => {
    const save = vi
      .fn<SaveFn>()
      .mockRejectedValueOnce(httpError(429, { retryAfter: 7 }))
      .mockImplementation(async (p) => p.map((x) => x.id))
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "a", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    expect(result.current.status).toBe("error")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6999)
    })
    expect(save).toHaveBeenCalledTimes(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(save).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe("saved")
  })

  it("CA6_RetryResetsBackoff", async () => {
    const save = vi
      .fn<SaveFn>()
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(httpError(503))
      .mockImplementation(async (p) => p.map((x) => x.id))
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "a", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000) // primer reintento
    })
    expect(save).toHaveBeenCalledTimes(2)
    await act(async () => {
      result.current.retry()
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(save).toHaveBeenCalledTimes(3)
    expect(result.current.pendingCount).toBe(0)
  })

  it("CA7_OfflineOnMountAndDuringTake_RetriesOnOnline", async () => {
    online = false
    const save = vi.fn<SaveFn>(async (p) => p.map((x) => x.id))
    const { result } = setup(save)
    expect(result.current.status).toBe("offline")

    act(() => result.current.markChanged("q1", "a", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS * 4)
    })
    expect(save).not.toHaveBeenCalled()
    expect(result.current.status).toBe("offline")

    online = true
    await act(async () => {
      window.dispatchEvent(new Event("online"))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe("saved")
  })

  it("CA7_NetworkFailureShowsOffline", async () => {
    const save = vi.fn<SaveFn>().mockRejectedValue(netError())
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "a", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    expect(result.current.status).toBe("offline")
  })

  it("CA8_BusinessErrorIsNotRetried", async () => {
    const save = vi.fn<SaveFn>().mockRejectedValue(httpError(400, { body: { code: "time_up" } }))
    const onBusinessError = vi.fn(() => "close" as const)
    const { result } = setup(save, onBusinessError)

    act(() => result.current.markChanged("q1", "a", undefined))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS + 60_000)
    })

    expect(save).toHaveBeenCalledTimes(1)
    expect(onBusinessError).toHaveBeenCalledTimes(1)
  })

  it("CA8_RejectedAnswerIsDroppedAndOthersContinue", async () => {
    const save = vi
      .fn<SaveFn>()
      .mockRejectedValueOnce(httpError(400, { body: { code: "answer_invalid" } }))
      .mockImplementation(async (p) => p.map((x) => x.id))
    const onBusinessError = vi.fn(() => ({ reject: ["q1"] }))
    const { result } = setup(save, onBusinessError)

    act(() => {
      result.current.markChanged("q1", "malo", undefined)
      result.current.markChanged("q2", "bueno", undefined)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1][0]).toEqual([{ id: "q2", value: "bueno" }])
    expect(result.current.pendingCount).toBe(0)
  })

  it("CA9_FlushReturnsFalseWhilePending", async () => {
    const save = vi.fn<SaveFn>().mockRejectedValue(httpError(503))
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "a", undefined))
    let ok = true
    await act(async () => {
      ok = await result.current.flush()
    })

    expect(save).toHaveBeenCalledTimes(1) // flush no espera al debounce
    expect(ok).toBe(false)
  })

  it("CA9_FlushReturnsTrueWhenAllConfirmed", async () => {
    const save = vi.fn<SaveFn>(async (p) => p.map((x) => x.id))
    const { result } = setup(save)

    act(() => result.current.markChanged("q1", "a", undefined))
    let ok = false
    await act(async () => {
      ok = await result.current.flush()
    })

    expect(ok).toBe(true)
    expect(result.current.pendingCount).toBe(0)
  })
})
