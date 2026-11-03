import Link from "next/link"
import { getTranslations } from "next-intl/server"
import {
  AUTH_LINK_CLASS,
  AUTH_SUBTITLE_CLASS,
  AUTH_TITLE_CLASS,
  AuthSplitShell,
} from "@/components/auth/AuthSplitShell"
import { DEFAULT_AUTH_REDIRECT } from "@/lib/auth/internal-path"

export async function generateMetadata() {
  const t = await getTranslations("Auth.serviceUnavailable")

  return {
    title: t("title"),
    description: t("description"),
  }
}

export default async function ServicioNoDisponiblePage() {
  const t = await getTranslations("Auth.serviceUnavailable")

  return (
    <AuthSplitShell>
      <div className="space-y-4">
        <h1 className={AUTH_TITLE_CLASS}>{t("title")}</h1>
        <p className={AUTH_SUBTITLE_CLASS}>{t("description")}</p>
        <p>
          <Link href={DEFAULT_AUTH_REDIRECT} className={AUTH_LINK_CLASS}>
            {t("retry")}
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  )
}
