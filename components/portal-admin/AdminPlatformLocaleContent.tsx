"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  AdminErrorPanel,
  AdminLoadingState,
  AdminPageFrame,
  AdminSurface,
} from "@/components/portal-admin/admin-page-chrome"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import { isLocale } from "@/i18n/routing"
import {
  getPlatformLocale,
  updatePlatformLocale,
  type PlatformCatalogUntranslatedText,
} from "@/lib/api/admin-platform-locale"

const SELECT_CLASS =
  "h-11 w-full max-w-sm rounded-md border border-border bg-card px-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"

type LoadState =
  | { status: "loading" }
  | {
      status: "ready"
      locale: string
      enabledLocales: string[]
      isConfigured: boolean
    }
  | { status: "error" }

type SnackbarState = {
  open: boolean
  variant: "success" | "error"
  message: string
}

function catalogLocales(values: unknown): string[] {
  const list = Array.isArray(values) ? values : ["es", "en", "de", "fr", "it"]
  const filtered = list.filter(
    (value): value is string => typeof value === "string" && isLocale(value),
  )
  return filtered.length > 0 ? filtered : ["es", "en", "de", "fr", "it"]
}

function isConflictError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status?: number }).status === 409
  )
}

const UNTRANSLATED_TEXTS_STORAGE_KEY = "ats.platformLocale.untranslatedTexts"

function isUntranslatedText(value: unknown): value is PlatformCatalogUntranslatedText {
  if (!value || typeof value !== "object") return false
  const item = value as Record<string, unknown>
  return (
    typeof item.catalog === "string" &&
    typeof item.key === "string" &&
    typeof item.currentText === "string"
  )
}

function readStoredUntranslatedTexts(): PlatformCatalogUntranslatedText[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.sessionStorage.getItem(UNTRANSLATED_TEXTS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isUntranslatedText)
  } catch {
    return []
  }
}

function writeStoredUntranslatedTexts(items: PlatformCatalogUntranslatedText[]) {
  if (typeof window === "undefined") return
  window.sessionStorage.setItem(UNTRANSLATED_TEXTS_STORAGE_KEY, JSON.stringify(items))
}

export function AdminPlatformLocaleContent() {
  const t = useTranslations("AdminPortal.platformLocale")
  const router = useRouter()
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" })
  const [selectedLocale, setSelectedLocale] = useState("es")
  const [saving, setSaving] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [untranslatedTexts, setUntranslatedTexts] = useState<
    PlatformCatalogUntranslatedText[]
  >(() => readStoredUntranslatedTexts())
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const load = useCallback(async () => {
    setLoadState({ status: "loading" })
    try {
      const response = await getPlatformLocale()
      const enabledLocales = catalogLocales(response.enabledLocales)
      setSelectedLocale(response.locale)
      setLoadState({
        status: "ready",
        locale: response.locale,
        enabledLocales,
        isConfigured: Boolean(response.isConfigured),
      })
    } catch {
      setLoadState({ status: "error" })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleConfirmSave = async () => {
    setSaving(true)
    try {
      const response = await updatePlatformLocale({ locale: selectedLocale })
      setSelectedLocale(response.locale)
      const texts = Array.isArray(response.untranslatedTexts)
        ? response.untranslatedTexts
        : []
      setUntranslatedTexts(texts)
      writeStoredUntranslatedTexts(texts)
      setLoadState({
        status: "ready",
        locale: response.locale,
        enabledLocales: catalogLocales(response.enabledLocales),
        isConfigured: true,
      })
      setConfirmOpen(false)
      setSnackbar({
        open: true,
        variant: "success",
        message: t("saved"),
      })
      router.refresh()
    } catch (error) {
      setConfirmOpen(false)
      if (isConflictError(error)) {
        setSnackbar({
          open: true,
          variant: "error",
          message: t("alreadyConfigured"),
        })
        await load()
        return
      }
      setSnackbar({
        open: true,
        variant: "error",
        message: t("saveError"),
      })
    } finally {
      setSaving(false)
    }
  }

  const localeLabel = (locale: string) =>
    t(`locales.${locale}` as "locales.es")

  return (
    <AdminPageFrame labelledBy="portal-admin-platform-locale-heading">
      <PortalPageHeader
        id="portal-admin-platform-locale-heading"
        title={t("title")}
        description={t("description")}
      />

      {loadState.status === "loading" ? (
        <AdminLoadingState label={t("loading")} />
      ) : null}

      {loadState.status === "error" ? (
        <AdminErrorPanel
          message={t("loadError")}
          retryLabel={t("retry")}
          onRetry={() => {
            void load()
          }}
        />
      ) : null}

      {loadState.status === "ready" && loadState.isConfigured ? (
        <AdminSurface className="max-w-xl space-y-4 p-5">
          <p className="font-sans text-sm text-foreground">
            {t("current", { locale: localeLabel(loadState.locale) })}
          </p>
          <p className="font-sans text-sm text-muted-foreground">
            {t("lockedNotice")}
          </p>
        </AdminSurface>
      ) : null}

      {loadState.status === "ready" && !loadState.isConfigured ? (
        <AdminSurface className="max-w-xl space-y-4 p-5">
          <p className="font-sans text-sm text-muted-foreground">
            {t("current", { locale: localeLabel(loadState.locale) })}
          </p>
          <div className="space-y-2">
            <label
              htmlFor="platform-locale-select"
              className="block font-sans text-sm font-medium text-foreground"
            >
              {t("fieldLabel")}
            </label>
            <select
              id="platform-locale-select"
              className={SELECT_CLASS}
              value={selectedLocale}
              onChange={(event) => setSelectedLocale(event.target.value)}
            >
              {loadState.enabledLocales.map((locale) => (
                <option key={locale} value={locale}>
                  {localeLabel(locale)}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={saving}
          >
            {saving ? t("saving") : t("save")}
          </Button>
        </AdminSurface>
      ) : null}

      {untranslatedTexts.length > 0 ? (
        <AdminSurface className="max-w-xl space-y-3 p-5">
          <h2 className="font-sans text-sm font-medium text-foreground">
            {t("untranslatedTitle")}
          </h2>
          <ul className="space-y-2 font-sans text-sm text-muted-foreground">
            {untranslatedTexts.map((item) => (
              <li key={`${item.catalog}:${item.key}`}>
                {item.catalog} · {item.key}: {item.currentText}
              </li>
            ))}
          </ul>
        </AdminSurface>
      ) : null}

      <Modal
        isOpen={confirmOpen}
        onClose={() => {
          if (!saving) setConfirmOpen(false)
        }}
        title={t("confirmTitle")}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={saving}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmSave()}
              disabled={saving}
            >
              {saving ? t("saving") : t("confirm")}
            </Button>
          </>
        }
      >
        <p className="font-sans text-sm text-foreground">{t("confirmBody")}</p>
      </Modal>

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </AdminPageFrame>
  )
}
