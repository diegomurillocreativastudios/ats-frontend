import { Check } from "lucide-react"

export interface StepIndicatorProps {
  /** Etiqueta accesible del `nav`. */
  navLabel: string
  /** Pasos en orden; `label` es el texto visible. */
  steps: readonly { id: string; label: string }[]
  /** Índice (0-based) del paso actual. */
  currentIndex: number
  className?: string
}

/**
 * Indicador horizontal de pasos de Portal Pruebas. Extraído de `PruebasEvaluationEditor`
 * para que el wizard de evaluaciones con IA (ATS-PR-003) use el mismo patrón.
 */
export function StepIndicator({ navLabel, steps, currentIndex, className = "" }: StepIndicatorProps) {
  return (
    <nav aria-label={navLabel} className={`hidden md:flex ${className}`}>
      <ol className="flex w-full items-center">
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex
          const isPast = index < currentIndex
          const isLast = index === steps.length - 1
          return (
            <li key={step.id} className={`flex min-w-0 items-center ${isLast ? "" : "flex-1"}`}>
              <span
                className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full font-sans text-xs font-semibold ${
                  isCurrent
                    ? "bg-vo-purple text-white"
                    : isPast
                      ? "bg-emerald-100 text-emerald-900"
                      : "border border-border bg-background text-muted-foreground"
                }`}
                aria-current={isCurrent ? "step" : undefined}
              >
                {isPast ? <Check className="size-4" aria-hidden /> : index + 1}
                <span className="sr-only">{step.label}</span>
              </span>
              <span
                className={`ml-2 hidden truncate font-sans text-xs font-medium lg:inline ${
                  isCurrent ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {step.label}
              </span>
              {isLast ? null : (
                <span aria-hidden className={`mx-3 h-px min-w-4 flex-1 ${isPast ? "bg-vo-purple" : "bg-border"}`} />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
