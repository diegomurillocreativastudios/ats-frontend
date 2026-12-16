"use client"

import { useTranslations } from "next-intl"

import {
  INVITATION_LANGUAGES,
  type InvitationLanguage,
} from "@/lib/pruebas/invitation-delivery"

/** T2850 CA-2: idioma del correo de invitación (Español por defecto). */
export function InvitationLanguageSelect({
  id,
  value,
  onChange,
  disabled = false,
}: {
  id: string
  value: InvitationLanguage
  onChange: (language: InvitationLanguage) => void
  disabled?: boolean
}) {
  const t = useTranslations("RecruiterPortal.assessmentStageSend.language")
  return (
    <div>
      <label htmlFor={id} className="block font-sans text-sm font-medium text-foreground">
        {t("label")}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as InvitationLanguage)}
        className="mt-1 block min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 font-sans text-sm sm:w-auto"
      >
        {INVITATION_LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {t(`options.${lang}`)}
          </option>
        ))}
      </select>
      <p className="mt-1 font-sans text-xs text-muted-foreground">{t("hint")}</p>
    </div>
  )
}
