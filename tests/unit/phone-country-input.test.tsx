import { describe, expect, it, vi, beforeEach } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import type { ComponentProps } from "react"

import { PhoneCountryInput } from "@/components/ui/PhoneCountryInput"
import { resetPhoneCountriesCache } from "@/lib/phone-countries"
import { getPhonePlaceholder } from "@/lib/phone-format"

const getBundledPhoneCountryRowsMock = vi.hoisted(() =>
  vi.fn(() => [
    { iso2: "SV", name: "El Salvador", phonecode: "503" },
    { iso2: "US", name: "United States", phonecode: "1" },
    { iso2: "MX", name: "Mexico", phonecode: "52" },
  ])
)

vi.mock("@/lib/phone-countries-data", () => ({
  getBundledPhoneCountryRows: getBundledPhoneCountryRowsMock,
}))

function renderPhone(
  props?: Partial<ComponentProps<typeof PhoneCountryInput>>
) {
  const onPhoneChange = vi.fn()
  const onCountryChange = vi.fn()
  render(
    <PhoneCountryInput
      phone="1234"
      countryIso2="SV"
      onPhoneChange={onPhoneChange}
      onCountryChange={onCountryChange}
      countryAriaLabel="Código de país"
      loadingLabel="Cargando países…"
      searchPlaceholder="Buscar país, ISO o código"
      emptyResultsLabel="No se encontraron países"
      {...props}
    />
  )
  return { onPhoneChange, onCountryChange }
}

describe("PhoneCountryInput", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetPhoneCountriesCache()
  })

  it("no monta las opciones hasta abrir el selector", async () => {
    renderPhone()

    expect(
      await screen.findByRole("button", { name: /Código de país: El Salvador/ })
    ).toBeInTheDocument()
    expect(screen.queryByRole("option")).not.toBeInTheDocument()
  })

  it("filtra países al escribir y notifica el ISO-2 al elegir", async () => {
    const { onCountryChange } = renderPhone()

    fireEvent.click(
      await screen.findByRole("button", { name: /Código de país: El Salvador/ })
    )

    expect(await screen.findByRole("option", { name: /Mexico/ })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: /United States/ })).toBeInTheDocument()

    fireEvent.change(screen.getByRole("combobox", { name: "Buscar país, ISO o código" }), {
      target: { value: "mex" },
    })

    expect(screen.getByRole("option", { name: /Mexico/ })).toBeInTheDocument()
    expect(screen.queryByRole("option", { name: /United States/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("option", { name: /Mexico/ }))

    expect(onCountryChange).toHaveBeenCalledWith("MX")
    expect(screen.queryByRole("option")).not.toBeInTheDocument()
  })

  it("reutiliza la carga de países entre montajes", async () => {
    const { unmount } = render(
      <PhoneCountryInput
        phone=""
        countryIso2="SV"
        onPhoneChange={vi.fn()}
        onCountryChange={vi.fn()}
        countryAriaLabel="Código de país"
        loadingLabel="Cargando países…"
        searchPlaceholder="Buscar país, ISO o código"
        emptyResultsLabel="No se encontraron países"
      />
    )

    await screen.findByRole("button", { name: /El Salvador/ })
    unmount()

    renderPhone()
    await screen.findByRole("button", { name: /El Salvador/ })

    expect(getBundledPhoneCountryRowsMock).toHaveBeenCalledTimes(1)
  })

  it("acepta solo dígitos, trunca según el país y muestra formato y placeholder por país", async () => {
    const { onPhoneChange } = renderPhone({
      phone: "71234567",
      countryIso2: "SV",
    })

    const input = screen.getByRole("textbox") as HTMLInputElement
    expect(input.value).toBe("7123 4567")
    expect(input.placeholder).toBe(getPhonePlaceholder("SV"))
    expect(input.inputMode).toBe("numeric")

    fireEvent.change(input, { target: { value: "abc 7123-4567-999!@#" } })
    expect(onPhoneChange).toHaveBeenLastCalledWith("71234567")
  })

  it("trunca los dígitos actuales si al cambiar de país exceden la longitud permitida", async () => {
    const { onPhoneChange, onCountryChange } = renderPhone({
      phone: "2015550123",
      countryIso2: "US",
    })

    const input = screen.getByRole("textbox") as HTMLInputElement
    expect(input.value).toBe("(201) 555-0123")
    expect(input.placeholder).toBe(getPhonePlaceholder("US"))

    fireEvent.click(
      await screen.findByRole("button", { name: /Código de país: United States/ })
    )
    fireEvent.click(await screen.findByRole("option", { name: /El Salvador/ }))

    expect(onPhoneChange).toHaveBeenCalledWith("20155501")
    expect(onCountryChange).toHaveBeenCalledWith("SV")
  })

  it("permite borrar un dígito cuando Backspace cae sobre un separador de formato", () => {
    const { onPhoneChange } = renderPhone({
      phone: "201",
      countryIso2: "US",
    })

    const input = screen.getByRole("textbox") as HTMLInputElement
    expect(input.value).toBe("(201)")

    fireEvent.change(input, { target: { value: "(201" } })
    expect(onPhoneChange).toHaveBeenCalledWith("20")
  })
})
