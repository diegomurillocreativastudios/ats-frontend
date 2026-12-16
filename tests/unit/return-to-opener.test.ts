import { afterEach, describe, expect, it, vi } from "vitest"
import {
  isModifiedOrNonPrimaryClick,
  returnToOpener,
} from "@/lib/candidato/return-to-opener"

describe("returnToOpener", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("assigns opener, closes, and skips navigate when close succeeds", () => {
    const assign = vi.fn()
    const navigate = vi.fn()
    let closed = false

    vi.stubGlobal("opener", {
      closed: false,
      location: { assign },
    })
    vi.stubGlobal("close", () => {
      closed = true
    })
    Object.defineProperty(window, "closed", {
      configurable: true,
      get: () => closed,
    })

    returnToOpener("/portal-candidato/evaluaciones/asg-1", navigate)

    expect(assign).toHaveBeenCalledWith("/portal-candidato/evaluaciones/asg-1")
    expect(navigate).not.toHaveBeenCalled()
  })

  it("navigates when there is no opener", () => {
    const navigate = vi.fn()
    vi.stubGlobal("opener", null)

    returnToOpener("/portal-candidato/evaluaciones", navigate)

    expect(navigate).toHaveBeenCalledWith("/portal-candidato/evaluaciones")
  })

  it("navigates when assign throws", () => {
    const navigate = vi.fn()
    vi.stubGlobal("opener", {
      closed: false,
      location: {
        assign: () => {
          throw new Error("blocked")
        },
      },
    })
    vi.stubGlobal("close", vi.fn())

    returnToOpener("/portal-candidato/evaluaciones/asg-1", navigate)

    expect(navigate).toHaveBeenCalledWith(
      "/portal-candidato/evaluaciones/asg-1",
    )
  })

  it("navigates when close does not mark the window closed", () => {
    const assign = vi.fn()
    const navigate = vi.fn()

    vi.stubGlobal("opener", {
      closed: false,
      location: { assign },
    })
    vi.stubGlobal("close", vi.fn())
    Object.defineProperty(window, "closed", {
      configurable: true,
      get: () => false,
    })

    returnToOpener("/portal-candidato/evaluaciones/asg-1", navigate)

    expect(assign).toHaveBeenCalledWith("/portal-candidato/evaluaciones/asg-1")
    expect(navigate).toHaveBeenCalledWith(
      "/portal-candidato/evaluaciones/asg-1",
    )
  })
})

describe("isModifiedOrNonPrimaryClick", () => {
  it("detects modifier keys and non-primary button", () => {
    expect(
      isModifiedOrNonPrimaryClick({
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        button: 0,
      }),
    ).toBe(true)
    expect(
      isModifiedOrNonPrimaryClick({
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        button: 1,
      }),
    ).toBe(true)
    expect(
      isModifiedOrNonPrimaryClick({
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        button: 0,
      }),
    ).toBe(false)
  })
})
