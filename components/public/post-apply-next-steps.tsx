"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  buildApplicationPortalHref,
  buildPostApplyLoginHref,
  buildPostApplyRegisterHref,
  isPostApplyAccessEnabled,
} from "@/lib/post-apply"

/**
 * Siguiente paso tras postular. Para quien no tiene sesión el texto es siempre el mismo:
 * no debe revelar si el correo ya tiene cuenta.
 */
export function PostApplyNextSteps({
  viewer,
  applicationId,
}: {
  viewer: PostApplyViewer
  applicationId?: string | null
}) {
  const t = useTranslations("PublicOpportunities.applicationForm.nextSteps")
  const tActions = useTranslations("PublicOpportunities.applicationForm.actions")

  const backLink = (className: string) => (
    <Link href="/portal-oportunidades" className={className}>
      {tActions("backToList")}
    </Link>
  )

  if (viewer === "staff") return <div>{backLink(PRIMARY_CLASS)}</div>

  if (viewer === "candidate") {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link
          href={buildApplicationPortalHref(applicationId)}
          className={PRIMARY_CLASS}
        >
          {t("viewApplication")}
        </Link>
        {backLink(SECONDARY_CLASS)}
      </div>
    )
  }

  const canCreateAccess = isPostApplyAccessEnabled()

  return (
    <section aria-labelledby="post-apply-title" className="space-y-4">
      <div>
        <h2
          id="post-apply-title"
          className="text-lg font-semibold text-foreground"
        >
          {t("title")}
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-6 text-muted-foreground">
          {canCreateAccess ? t("bodyCreate") : t("bodySignIn")}
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {canCreateAccess ? (
          <Link
            href={buildPostApplyRegisterHref(applicationId)}
            className={PRIMARY_CLASS}
          >
            {t("createAccess")}
          </Link>
        ) : null}
        <Link
          href={buildPostApplyLoginHref(applicationId)}
          className={canCreateAccess ? SECONDARY_CLASS : PRIMARY_CLASS}
        >
          {t("signIn")}
        </Link>
        {backLink(TEXT_CLASS)}
      </div>
    </section>
  )
}

const BASE_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre focus-visible:ring-offset-2"
const PRIMARY_CLASS = `${BASE_CLASS} bg-ats-terracotta text-ats-warm-white hover:opacity-95`
const SECONDARY_CLASS = `${BASE_CLASS} border border-border text-foreground hover:bg-muted`
const TEXT_CLASS = `${BASE_CLASS} text-muted-foreground hover:text-foreground`

export type PostApplyViewer = "candidate" | "guest" | "staff"
