import { useState } from "react"
import { describe, expect, it } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import {
  SearchableMultiSelect,
  filterMultiSelectOptions,
  normalizeSearchText,
  type MultiSelectOption,
} from "@/components/ui/searchable-multi-select"

const OPTIONS: MultiSelectOption[] = [
  { value: "1", label: "Álvaro Núñez" },
  { value: "2", label: "Beatriz Pérez" },
  { value: "3", label: "ÑANDÚ Gómez" },
  { value: "4", label: "Carlos Ruiz" },
]

const LABELS = {
  placeholder: "Selecciona",
  selectedSummary: (count: number) => `${count} seleccionados`,
  searchPlaceholder: "Buscar…",
  searchAria: "Buscar candidato",
  listAria: "Candidatos",
  noResults: "Sin resultados",
  loading: "Cargando",
  selectVisible: "Seleccionar visibles",
  clear: "Limpiar",
  moreSelected: (count: number) => `+${count} más`,
  removeOption: (label: string) => `Quitar ${label}`,
}

function Harness({ maxChips }: { maxChips?: number }) {
  const [selected, setSelected] = useState<MultiSelectOption[]>([])
  return (
    <SearchableMultiSelect
      testId="ms"
      options={OPTIONS}
      selected={selected}
      onChange={setSelected}
      labels={LABELS}
      maxChips={maxChips}
    />
  )
}

describe("normalizeSearchText / filterMultiSelectOptions", () => {
  it("ignores case, accents and surrounding spaces", () => {
    expect(normalizeSearchText("  ÁLVARO ñ ")).toBe("alvaro n")
    expect(filterMultiSelectOptions(OPTIONS, "alvaro").map((o) => o.value)).toEqual(["1"])
    expect(filterMultiSelectOptions(OPTIONS, "NUNEZ").map((o) => o.value)).toEqual(["1"])
    expect(filterMultiSelectOptions(OPTIONS, "perez").map((o) => o.value)).toEqual(["2"])
    expect(filterMultiSelectOptions(OPTIONS, "nandu").map((o) => o.value)).toEqual(["3"])
    expect(filterMultiSelectOptions(OPTIONS, "   ")).toHaveLength(4)
    expect(filterMultiSelectOptions(OPTIONS, "zzz")).toEqual([])
  })
})

describe("SearchableMultiSelect", () => {
  it("stays open while picking several options and summarises the selection", () => {
    render(<Harness />)
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("Selecciona")
    fireEvent.click(screen.getByTestId("ms-trigger"))
    const options = screen.getAllByTestId("ms-option")
    expect(options).toHaveLength(4)

    fireEvent.click(options[0])
    fireEvent.click(screen.getAllByTestId("ms-option")[1])

    // Still open, both checked.
    expect(screen.getByTestId("ms-panel")).toBeInTheDocument()
    expect(
      screen.getAllByTestId("ms-option").filter((o) => o.getAttribute("aria-selected") === "true"),
    ).toHaveLength(2)
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("2 seleccionados")
  })

  it("filters from the inner search without closing and keeps earlier picks", () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId("ms-trigger"))
    fireEvent.click(screen.getAllByTestId("ms-option")[0]) // Álvaro

    fireEvent.change(screen.getByTestId("ms-search"), { target: { value: "PEREZ" } })
    const filtered = screen.getAllByTestId("ms-option")
    expect(filtered).toHaveLength(1)
    expect(filtered[0]).toHaveTextContent("Beatriz Pérez")
    fireEvent.click(filtered[0])

    fireEvent.change(screen.getByTestId("ms-search"), { target: { value: "" } })
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("2 seleccionados")
    expect(screen.getByTestId("ms-panel")).toBeInTheDocument()
  })

  it("shows the empty message when nothing matches", () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId("ms-trigger"))
    fireEvent.change(screen.getByTestId("ms-search"), { target: { value: "xyz" } })
    expect(screen.getByText("Sin resultados")).toBeInTheDocument()
  })

  it("toggles with the keyboard and closes on Escape", () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId("ms-trigger"))
    const search = screen.getByTestId("ms-search")
    fireEvent.keyDown(search, { key: "ArrowDown" })
    fireEvent.keyDown(search, { key: "Enter" })
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("1 seleccionados")
    fireEvent.keyDown(search, { key: "Escape" })
    expect(screen.queryByTestId("ms-panel")).not.toBeInTheDocument()
  })

  it("selects every visible option, clears, and collapses extra chips", () => {
    render(<Harness maxChips={2} />)
    fireEvent.click(screen.getByTestId("ms-trigger"))
    fireEvent.change(screen.getByTestId("ms-search"), { target: { value: "a" } })
    fireEvent.click(screen.getByText("Seleccionar visibles"))
    // "a" matches all four names once accents are ignored.
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("4 seleccionados")
    expect(screen.getByTestId("ms-chips")).toHaveTextContent("+2 más")
    expect(screen.getByTestId("ms-chips").querySelectorAll("li")).toHaveLength(3)

    fireEvent.click(screen.getByText("Limpiar"))
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("Selecciona")
  })

  it("removes a single chip", () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId("ms-trigger"))
    fireEvent.click(screen.getAllByTestId("ms-option")[3])
    fireEvent.click(screen.getByLabelText("Quitar Carlos Ruiz"))
    expect(screen.getByTestId("ms-trigger")).toHaveTextContent("Selecciona")
  })
})
