import { Check } from "lucide-react"

export interface SelectionMarkProps {
  checked: boolean
  /** `radio` para elegir una opción, `checkbox` para elegir varias. */
  shape?: "radio" | "checkbox"
  disabled?: boolean
}

/**
 * Indicador visual de una opción elegible. Va junto a un `<input className="peer sr-only">`
 * dentro del mismo `<label>`: el input conserva teclado y lector de pantalla.
 */
export function SelectionMark({ checked, shape = "checkbox", disabled = false }: SelectionMarkProps) {
  const rounding = shape === "radio" ? "rounded-full" : "rounded-md"
  const tone = checked ? "border-vo-purple bg-vo-purple text-white" : "border-border bg-white text-transparent"
  return (
    <span
      aria-hidden
      className={`mt-0.5 flex size-5 shrink-0 items-center justify-center border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-vo-purple peer-focus-visible:ring-offset-2 ${rounding} ${tone} ${
        disabled ? "opacity-50" : ""
      }`}
    >
      <Check className="size-3.5" strokeWidth={3} />
    </span>
  )
}
