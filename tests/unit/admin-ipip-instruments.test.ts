import { beforeEach, describe, expect, it, vi } from "vitest"

import { apiClient, type ApiClientError } from "@/lib/api"
import {
  getIpipHttpStatus,
  getIpipInstrumentVersion,
  groupIpipItemsByScale,
  listIpipInstruments,
  listIpipInstrumentVersions,
  normalizeIpipInstrument,
  normalizeIpipInstrumentsList,
  normalizeIpipVersionDetail,
  truncateContentHash,
} from "@/lib/api/admin-ipip-instruments"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
  },
}))

const getMock = apiClient.get as ReturnType<typeof vi.fn>

beforeEach(() => {
  getMock.mockReset()
})

describe("normalizeIpipInstrument", () => {
  it("acepta camelCase del contrato", () => {
    expect(
      normalizeIpipInstrument({
        id: "i1",
        code: "mini-ipip",
        name: "Mini-IPIP",
        latestPublishedVersionLabel: "20-item-v1",
        versionCount: 1,
      }),
    ).toEqual({
      id: "i1",
      code: "mini-ipip",
      name: "Mini-IPIP",
      latestPublishedVersionLabel: "20-item-v1",
      versionCount: 1,
    })
  })

  it("conserva latestPublishedVersionLabel null", () => {
    expect(
      normalizeIpipInstrument({
        id: "i2",
        code: "draft-only",
        name: "Draft",
        latestPublishedVersionLabel: null,
        versionCount: 0,
      })?.latestPublishedVersionLabel,
    ).toBeNull()
  })
})

describe("normalizeIpipInstrumentsList", () => {
  it("devuelve lista vacía ante []", () => {
    expect(normalizeIpipInstrumentsList([])).toEqual([])
  })
})

describe("listIpipInstruments", () => {
  it("llama el endpoint de instrumentos", async () => {
    getMock.mockResolvedValue([])
    await expect(listIpipInstruments()).resolves.toEqual([])
    expect(getMock).toHaveBeenCalledWith("/api/admin/ipip/instruments")
  })
})

describe("listIpipInstrumentVersions", () => {
  it("propaga 404 del backend", async () => {
    const err = new Error("not found") as ApiClientError
    err.status = 404
    getMock.mockRejectedValue(err)
    await expect(listIpipInstrumentVersions("missing")).rejects.toMatchObject({
      status: 404,
    })
    expect(getIpipHttpStatus(err)).toBe(404)
  })
})

describe("getIpipInstrumentVersion", () => {
  it("normaliza detalle camelCase", async () => {
    getMock.mockResolvedValue({
      id: "v1",
      versionLabel: "20-item-v1",
      status: "Published",
      scaleMin: 1,
      scaleMax: 5,
      instructions: "Indica qué tan preciso es cada enunciado.",
      scales: [
        {
          key: "extraversion",
          displayName: "Extraversión",
          sortOrder: 1,
          expectedItemCount: 4,
        },
      ],
      items: [
        {
          itemCode: "E1",
          prompt: "Soy la vida de la fiesta.",
          sortOrder: 1,
          scaleKey: "extraversion",
          reverseScored: false,
          weight: 1,
        },
        {
          itemCode: "E2",
          prompt: "No hablo mucho.",
          sortOrder: 2,
          scaleKey: "extraversion",
          reverseScored: true,
          weight: 1,
        },
      ],
    })

    const detail = await getIpipInstrumentVersion("i1", "v1")
    expect(detail.versionLabel).toBe("20-item-v1")
    expect(detail.items).toHaveLength(2)
    expect(detail.items[1]?.reverseScored).toBe(true)
    expect(getMock).toHaveBeenCalledWith(
      "/api/admin/ipip/instruments/i1/versions/v1",
    )
  })

  it("lanza 404 si el cuerpo no es un detalle válido", async () => {
    getMock.mockResolvedValue({ unexpected: true })
    await expect(getIpipInstrumentVersion("i1", "v1")).rejects.toMatchObject({
      status: 404,
    })
  })
})

describe("normalizeIpipVersionDetail", () => {
  it("rechaza status desconocido", () => {
    expect(
      normalizeIpipVersionDetail({
        id: "v1",
        versionLabel: "x",
        status: "Archived",
        scaleMin: 1,
        scaleMax: 5,
        instructions: "x",
        scales: [],
        items: [],
      }),
    ).toBeNull()
  })
})

describe("groupIpipItemsByScale", () => {
  it("ordena escalas e ítems y agrupa scaleKey desconocido al final", () => {
    const groups = groupIpipItemsByScale(
      [
        {
          key: "agreeableness",
          displayName: "Amabilidad",
          sortOrder: 2,
          expectedItemCount: 1,
        },
        {
          key: "extraversion",
          displayName: "Extraversión",
          sortOrder: 1,
          expectedItemCount: 2,
        },
      ],
      [
        {
          itemCode: "E2",
          prompt: "b",
          sortOrder: 2,
          scaleKey: "extraversion",
          reverseScored: true,
          weight: 1,
        },
        {
          itemCode: "X1",
          prompt: "orphan",
          sortOrder: 1,
          scaleKey: "unknown",
          reverseScored: false,
          weight: 1,
        },
        {
          itemCode: "E1",
          prompt: "a",
          sortOrder: 1,
          scaleKey: "extraversion",
          reverseScored: false,
          weight: 1,
        },
        {
          itemCode: "A1",
          prompt: "c",
          sortOrder: 1,
          scaleKey: "agreeableness",
          reverseScored: false,
          weight: 1,
        },
      ],
      "Sin escala",
    )

    expect(groups.map((group) => group.key)).toEqual([
      "extraversion",
      "agreeableness",
      "__ungrouped__",
    ])
    expect(groups[0]?.items.map((item) => item.itemCode)).toEqual(["E1", "E2"])
    expect(groups[2]?.displayName).toBe("Sin escala")
    expect(groups[2]?.items).toHaveLength(1)
  })

  it("mantiene escalas sin ítems", () => {
    const groups = groupIpipItemsByScale(
      [
        {
          key: "extraversion",
          displayName: "Extraversión",
          sortOrder: 1,
          expectedItemCount: 4,
        },
      ],
      [],
      "Sin escala",
    )
    expect(groups).toHaveLength(1)
    expect(groups[0]?.items).toEqual([])
  })
})

describe("truncateContentHash", () => {
  it("recorta a 12 caracteres", () => {
    expect(truncateContentHash("abcdefghijklmnop")).toBe("abcdefghijkl")
  })
})
