import { describe, expect, it } from "vitest"

import {
  planPdfPages,
  type PdfBlock,
} from "@/lib/pdf/pdf-page-breaks"

function block(
  id: string,
  height: number,
  extras: Partial<PdfBlock> = {},
): PdfBlock {
  return {
    id,
    height,
    group: null,
    repeat: false,
    ...extras,
  }
}

describe("planPdfPages", () => {
  it("keeps two blocks that fit and moves the third to the next page", () => {
    const pages = planPdfPages(
      [block("a", 80), block("b", 80), block("c", 80)],
      200,
    )

    expect(pages).toEqual([
      { blockIds: ["a", "b"], repeatHeaderId: null },
      { blockIds: ["c"], repeatHeaderId: null },
    ])
  })

  it("reserves repeated header height when a group continues on the next page", () => {
    const pages = planPdfPages(
      [
        block("header", 40, { group: "ranking", repeat: true }),
        block("r1", 90, { group: "ranking" }),
        block("r2", 90, { group: "ranking" }),
        block("r3", 90, { group: "ranking" }),
      ],
      200,
    )

    expect(pages).toEqual([
      { blockIds: ["header", "r1"], repeatHeaderId: null },
      { blockIds: ["r2"], repeatHeaderId: "header" },
      { blockIds: ["r3"], repeatHeaderId: "header" },
    ])
  })

  it("puts an oversized block alone on its page", () => {
    const pages = planPdfPages(
      [block("huge", 400), block("next", 50)],
      200,
    )

    expect(pages).toEqual([
      { blockIds: ["huge"], repeatHeaderId: null },
      { blockIds: ["next"], repeatHeaderId: null },
    ])
  })

  it("does not mix a following block onto an oversized block page", () => {
    const pages = planPdfPages(
      [block("a", 50), block("huge", 400), block("b", 50)],
      200,
    )

    expect(pages).toEqual([
      { blockIds: ["a"], repeatHeaderId: null },
      { blockIds: ["huge"], repeatHeaderId: null },
      { blockIds: ["b"], repeatHeaderId: null },
    ])
  })

  it("keeps a header with the following row instead of stranding it", () => {
    const pages = planPdfPages(
      [
        block("filler", 70),
        block("header", 20, {
          group: "ranking:vac-1",
          repeat: true,
          keepWithNext: true,
        }),
        block("row", 20, { group: "ranking:vac-1" }),
      ],
      100,
      0,
    )

    expect(pages).toEqual([
      { blockIds: ["filler"], repeatHeaderId: null },
      { blockIds: ["header", "row"], repeatHeaderId: null },
    ])
  })

  it("returns an empty list for an empty input", () => {
    expect(planPdfPages([], 200)).toEqual([])
  })

  it("keeps a header with the next two rows when they fit on a fresh page", () => {
    const pages = planPdfPages(
      [
        block("filler", 70),
        block("header", 20, {
          group: "ranking:vac-1",
          repeat: true,
          keepWithNext: true,
          keepWithNextCount: 2,
        }),
        block("row-1", 20, { group: "ranking:vac-1" }),
        block("row-2", 20, { group: "ranking:vac-1" }),
        block("row-3", 20, { group: "ranking:vac-1" }),
      ],
      100,
      0,
    )

    expect(pages[0]).toEqual({ blockIds: ["filler"], repeatHeaderId: null })
    expect(pages[1]?.blockIds.slice(0, 3)).toEqual(["header", "row-1", "row-2"])
  })

  it("keeps a continuation header when the next group starts on that page", () => {
    const pages = planPdfPages(
      [
        block("h1", 20, { group: "a", repeat: true }),
        block("r1", 50, { group: "a" }),
        block("r2", 50, { group: "a" }),
        block("h2", 20, { group: "b", repeat: true }),
        block("r3", 50, { group: "b" }),
      ],
      100,
      0,
      0,
    )

    expect(pages).toEqual([
      { blockIds: ["h1", "r1"], repeatHeaderId: null },
      { blockIds: ["r2", "h2"], repeatHeaderId: "h1" },
      { blockIds: ["r3"], repeatHeaderId: "h2" },
    ])
  })

  it("uses the section gap between groups and no gap inside a group", () => {
    const pages = planPdfPages(
      [
        block("a", 40, { group: "one" }),
        block("b", 40, { group: "one" }),
        block("c", 20, { group: "two" }),
      ],
      100,
      0,
      30,
    )

    expect(pages).toEqual([
      { blockIds: ["a", "b"], repeatHeaderId: null },
      { blockIds: ["c"], repeatHeaderId: null },
    ])
  })
})
