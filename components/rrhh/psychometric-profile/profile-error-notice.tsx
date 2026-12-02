"use client"

import { useTranslations } from "next-intl"

import type { PsychometricProfileError } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import { profileErrorKey } from "@/lib/pruebas/psychometric-profile"

export interface ProfileErrorNoticeProps {
  error: PsychometricProfileError
  /** Reintento para `ai_unavailable`. */
  onRetry?: () => void
}

/** Error de una acción: mensaje por código y, si aplica, lo que quedó fuera de personalidad. */
export function ProfileErrorNotice({ error, onRetry }: ProfileErrorNoticeProps) {
  const t = useTranslations("PsychometricProfile")
  const key = profileErrorKey(error)
  const showRetry = key === "aiUnavailable" && onRetry
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-white px-4 py-3 font-sans text-sm text-foreground">
      <p className="font-medium">{t(`errors.${key}`)}</p>
      {error.outOfScope.length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-muted-foreground">{t("outOfScope.heading")}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {error.outOfScope.map((item) => (
              <li key={item.text}>
                <span className="text-foreground">{item.text}</span>
                {item.reason ? ` — ${item.reason}` : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {showRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
        >
          {t("retry")}
        </button>
      ) : null}
    </div>
  )
}
