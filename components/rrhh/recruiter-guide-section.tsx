import type { LucideIcon } from "lucide-react"
import { CheckCircle2, ClipboardList, Compass, Search } from "lucide-react"
import type { RecruiterGuide } from "@/lib/vacancies/recruiter-guide"

export interface RecruiterGuideSectionLabels {
  title: string
  hint: string
  probeFocus: string
  approach: string
  fitnessChecks: string
}

export interface RecruiterGuideSectionProps {
  guide: RecruiterGuide | null
  labels: RecruiterGuideSectionLabels
  variant?: "full" | "compact"
}

export const RECRUITER_GUIDE_FIELD_STYLES = {
  probeFocus: {
    card: "border-sky-200/70 bg-sky-50/80",
    badge: "bg-sky-100 text-sky-900",
    icon: "text-sky-700",
    Icon: Search,
  },
  approach: {
    card: "border-vo-purple/25 bg-vo-purple/5",
    badge: "bg-vo-purple/15 text-vo-purple",
    icon: "text-vo-purple",
    Icon: Compass,
  },
  fitnessChecks: {
    card: "border-teal-200/70 bg-teal-50/80",
    badge: "bg-teal-100 text-teal-900",
    icon: "text-teal-700",
    Icon: CheckCircle2,
  },
} as const

type GuideFieldKey = keyof typeof RECRUITER_GUIDE_FIELD_STYLES

function GuideFieldCard({
  fieldKey,
  label,
  text,
  variant,
}: {
  fieldKey: GuideFieldKey
  label: string
  text: string
  variant: "full" | "compact"
}) {
  const style = RECRUITER_GUIDE_FIELD_STYLES[fieldKey]
  const Icon: LucideIcon = style.Icon
  const isCompact = variant === "compact"

  return (
    <div
      className={`rounded-lg border ${style.card} ${isCompact ? "px-2.5 py-2" : "px-3 py-2.5"}`}
    >
      <div className="mb-1.5 flex items-center gap-1.5">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${style.icon}`} aria-hidden />
        <h4
          className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide ${style.badge}`}
        >
          {label}
        </h4>
      </div>
      <p
        className={
          isCompact
            ? "line-clamp-2 font-sans text-xs leading-relaxed text-foreground"
            : "whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700"
        }
      >
        {text}
      </p>
    </div>
  )
}

export function RecruiterGuideSection({
  guide,
  labels,
  variant = "full",
}: RecruiterGuideSectionProps) {
  if (guide == null) return null

  const isCompact = variant === "compact"
  const fields: { key: GuideFieldKey; label: string; text: string | null }[] = [
    { key: "probeFocus", label: labels.probeFocus, text: guide.probeFocus },
    { key: "approach", label: labels.approach, text: guide.approach },
    { key: "fitnessChecks", label: labels.fitnessChecks, text: guide.fitnessChecks },
  ]
  const visible = fields.filter((f) => f.text != null)

  if (visible.length === 0) return null

  return (
    <div
      className={
        isCompact
          ? "rounded-lg border border-vo-purple/25 bg-vo-purple/5 px-2.5 py-2 shadow-sm"
          : "rounded-xl border border-border bg-background p-4 shadow-sm ring-1 ring-vo-purple/30"
      }
    >
      <div className={`flex items-center gap-1.5 ${isCompact ? "mb-1.5" : "mb-2"}`}>
        <ClipboardList
          className={`shrink-0 ${isCompact ? "h-3.5 w-3.5 text-vo-purple" : "h-4 w-4 text-vo-purple"}`}
          aria-hidden
        />
        <h3
          className={
            isCompact
              ? "font-sans text-[10px] font-semibold uppercase tracking-wide text-vo-purple"
              : "font-sans text-sm font-semibold text-vo-purple"
          }
        >
          {labels.title}
        </h3>
      </div>
      {!isCompact && labels.hint.trim() !== "" ? (
        <p className="mb-3 font-sans text-xs leading-relaxed text-slate-600">{labels.hint}</p>
      ) : null}
      <div className={`flex flex-col ${isCompact ? "gap-1.5" : "gap-2.5"}`}>
        {visible.map((field) => (
          <GuideFieldCard
            key={field.key}
            fieldKey={field.key}
            label={field.label}
            text={field.text as string}
            variant={variant}
          />
        ))}
      </div>
    </div>
  )
}
