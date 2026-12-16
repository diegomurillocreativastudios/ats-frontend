"use client"

import { useId, useState } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/Button"
import { consentControlKeys } from "@/lib/candidato/consent"

/**
 * Pantalla de consentimiento general de la toma (T2800), común al enlace y al portal.
 * El texto sale del payload (tipo de prueba, tiempo límite, cámara); no hay números fijos aquí.
 */

const PRIVACY_HREF = "/privacy-policy"

export interface ConsentScreenProps {
  textVersion: string
  isPsychometric: boolean
  durationMinutes: number | null
  /** Con cámara el botón lleva a la pantalla de la cámara; sin ella inicia la prueba. */
  hasWebcam: boolean
  /** El servidor rechazó el consentimiento (409): se avisa de que hay que aceptar. */
  notice: "required" | "changed" | null
  isBusy: boolean
  onAccept: () => void
}

export function ConsentScreen({
  textVersion,
  isPsychometric,
  durationMinutes,
  hasWebcam,
  notice,
  isBusy,
  onAccept,
}: ConsentScreenProps) {
  const t = useTranslations("AssessmentTake.consent")
  const checkboxId = useId()
  const [accepted, setAccepted] = useState(false)
  const controls = consentControlKeys({ hasWebcam, hasTimeLimit: durationMinutes != null && durationMinutes > 0 })

  return (
    <section
      data-testid="assessment-consent"
      aria-labelledby={`${checkboxId}-title`}
      className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <div className="flex flex-col gap-1">
        <p className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("step")}</p>
        <h1 id={`${checkboxId}-title`} className="text-balance font-display text-2xl font-bold text-foreground">
          {t("title")}
        </h1>
      </div>

      <div className="flex flex-col gap-1.5">
        <h2 className="font-sans text-sm font-semibold text-foreground">{t("purposeTitle")}</h2>
        <p className="font-sans text-sm text-foreground">{t("purpose")}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <h2 className="font-sans text-sm font-semibold text-foreground">{t("controlsTitle")}</h2>
        <p className="font-sans text-sm text-foreground">{t("controlsIntro")}</p>
        <ul className="list-disc space-y-1 pl-5 font-sans text-sm text-foreground">
          {controls.map((key) => (
            <li key={key}>{t(`controls.${key}`, { minutes: durationMinutes ?? 0 })}</li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-1.5">
        <h2 className="font-sans text-sm font-semibold text-foreground">{t("usageTitle")}</h2>
        <p className="font-sans text-sm text-foreground">{t("usage")}</p>
        <p className="font-sans text-sm text-foreground">
          {t.rich("privacy", {
            link: (chunks) => (
              <a
                href={PRIVACY_HREF}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
              >
                {chunks}
              </a>
            ),
          })}
        </p>
      </div>

      {isPsychometric ? (
        <div className="flex flex-col gap-1.5" data-testid="assessment-consent-psychometric">
          <h2 className="font-sans text-sm font-semibold text-foreground">{t("psychometricTitle")}</h2>
          <p className="font-sans text-sm text-foreground">{t("psychometric")}</p>
        </div>
      ) : null}

      <div className="flex items-start gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          disabled={isBusy}
          className="mt-0.5 size-5 shrink-0 accent-[var(--vo-purple)]"
        />
        <label htmlFor={checkboxId} className="font-sans text-sm text-foreground">
          {t("checkbox")}
          {textVersion ? (
            <span className="block text-xs text-muted-foreground">{t("version", { version: textVersion })}</span>
          ) : null}
        </label>
      </div>

      {notice ? (
        <p role="alert" className="font-sans text-sm text-destructive">
          {notice === "changed" ? t("changed") : t("required")}
        </p>
      ) : null}

      <div>
        <Button
          onClick={onAccept}
          loading={isBusy}
          disabled={!accepted || isBusy}
          className="min-h-11 w-full px-6 sm:w-auto"
          data-testid="assessment-consent-accept"
        >
          {hasWebcam ? t("acceptContinue") : t("acceptStart")}
        </Button>
      </div>
    </section>
  )
}
