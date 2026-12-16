import { useTranslations } from "next-intl"
import { Lock } from "lucide-react"

const BADGE_CLASS =
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-sans text-xs font-medium"

interface IpipBadgesProps {
  /** "template": official catalog form. "copy": company copy with locked questions. */
  variant: "template" | "copy"
}

/** "Fuente oficial IPIP" plus "No editable" (template) or "Preguntas bloqueadas" (copy). */
export function IpipBadges({ variant }: IpipBadgesProps) {
  const t = useTranslations("PruebasPortal.ipipCopy.badges")
  return (
    <>
      <span
        className={`${BADGE_CLASS} border-emerald-300 bg-emerald-50 text-emerald-900`}
      >
        {t("officialSource")}
      </span>
      <span className={`${BADGE_CLASS} border-border bg-muted text-foreground`}>
        <Lock className="size-3" aria-hidden />
        {variant === "template" ? t("notEditable") : t("questionsLocked")}
      </span>
    </>
  )
}
