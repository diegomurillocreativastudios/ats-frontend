"use client"

import { useCallback, useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { ShieldOff } from "lucide-react"

import {
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  ADMIN_THEAD_CLASS,
  ADMIN_TR_CLASS,
  AdminPageFrame,
} from "@/components/portal-admin/admin-page-chrome"
import {
  AdminCatalogCheckboxField,
  AdminCatalogFormModal,
  AdminCatalogListLayout,
} from "@/components/portal-admin/admin-catalog-list-layout"
import { Input } from "@/components/ui/Input"
import Snackbar from "@/components/ui/Snackbar"
import {
  createRestrictionReason,
  listAdminRestrictionReasons,
  readRestrictionErrorCode,
  setRestrictionReasonActive,
  type RestrictionEffect,
  type RestrictionReason,
} from "@/lib/api/candidate-restrictions"
import {
  RESTRICTION_PILL_HIDE,
  RESTRICTION_PILL_LABEL,
  RESTRICTION_PILL_NEUTRAL,
} from "@/components/rrhh/restrictions/restriction-format"

const NAME_MAX_LENGTH = 120
const FORM_ID = "restriction-reason-form"

type Snack = { open: boolean; variant: "success" | "error" | "warning"; message: string }

/** CA-45: catálogo de motivos de restricción (solo Admin). */
export function AdminRestrictionReasonsContent() {
  const t = useTranslations("CandidateRestrictions")
  const baseId = useId()

  const [items, setItems] = useState<RestrictionReason[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState("")
  const [effect, setEffect] = useState<RestrictionEffect>("Hide")
  const [requiresEndDate, setRequiresEndDate] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [snack, setSnack] = useState<Snack>({ open: false, variant: "success", message: "" })

  const errorText = useCallback(
    (err: unknown) => {
      const code = readRestrictionErrorCode(err)
      return code && code.startsWith("restriction_reason") ? t(`errors.${code}`) : t("errors.generic")
    },
    [t],
  )

  const loadList = useCallback(async () => {
    setLoading(true)
    setListError(null)
    try {
      setItems(await listAdminRestrictionReasons())
    } catch {
      setItems([])
      setListError(t("admin.loadError"))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void loadList()
  }, [loadList])

  const openCreate = () => {
    setName("")
    setEffect("Hide")
    setRequiresEndDate(false)
    setFormError(null)
    setFormOpen(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const trimmed = name.trim()
    if (!trimmed) {
      setFormError(t("errors.restriction_reason_name_required"))
      return
    }
    setSubmitting(true)
    setFormError(null)
    try {
      const created = await createRestrictionReason({ name: trimmed, effect, requiresEndDate })
      setItems((cur) => [...cur, created].sort((a, b) => a.name.localeCompare(b.name)))
      setFormOpen(false)
      setSnack({ open: true, variant: "success", message: t("admin.created") })
    } catch (err) {
      setFormError(errorText(err))
    } finally {
      setSubmitting(false)
    }
  }

  const toggleActive = async (reason: RestrictionReason) => {
    setBusyId(reason.id)
    try {
      const updated = await setRestrictionReasonActive(reason.id, !reason.isActive)
      setItems((cur) => cur.map((r) => (r.id === reason.id ? { ...r, ...updated, id: r.id } : r)))
      setSnack({ open: true, variant: "success", message: t("admin.updated") })
    } catch (err) {
      setSnack({ open: true, variant: "error", message: errorText(err) })
    } finally {
      setBusyId(null)
    }
  }

  const headingId = "portal-admin-restriction-reasons-heading"
  const effectHintId = `${baseId}-effect-hint`

  return (
    <AdminPageFrame labelledBy={headingId}>
      <AdminCatalogListLayout
        headingId={headingId}
        title={t("admin.title")}
        description={t("admin.description")}
        loading={loading}
        error={listError}
        onRetry={() => void loadList()}
        retryLabel={t("view.retry")}
        isEmpty={!loading && !listError && items.length === 0}
        emptyIcon={ShieldOff}
        emptyTitle={t("admin.empty")}
        onCreate={openCreate}
        createLabel={t("admin.new")}
        onRefresh={() => void loadList()}
        refreshLabel={t("view.retry")}
        listAria={t("admin.title")}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left font-sans text-sm" aria-label={t("admin.title")}>
            <thead className={ADMIN_THEAD_CLASS}>
              <tr>
                <th className={ADMIN_TH_CLASS}>{t("admin.name")}</th>
                <th className={ADMIN_TH_CLASS}>{t("admin.effect")}</th>
                <th className={ADMIN_TH_CLASS}>{t("admin.requiresEndDate")}</th>
                <th className={ADMIN_TH_CLASS}>{t("admin.status")}</th>
                <th className={`${ADMIN_TH_CLASS} text-right`}>{t("admin.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((reason) => (
                <tr key={reason.id} className={ADMIN_TR_CLASS}>
                  <td className={ADMIN_TD_CLASS}>
                    <span className="font-medium text-foreground">{reason.name}</span>
                  </td>
                  <td className={ADMIN_TD_CLASS}>
                    <span className={reason.effect === "Hide" ? RESTRICTION_PILL_HIDE : RESTRICTION_PILL_LABEL}>
                      {reason.effect === "Hide" ? t("admin.effectHide") : t("admin.effectLabel")}
                    </span>
                  </td>
                  <td className={ADMIN_TD_CLASS}>
                    <span className="text-foreground">{reason.requiresEndDate ? t("admin.yes") : t("admin.no")}</span>
                  </td>
                  <td className={ADMIN_TD_CLASS}>
                    <span className={reason.isActive ? RESTRICTION_PILL_NEUTRAL : `${RESTRICTION_PILL_NEUTRAL} opacity-60`}>
                      {reason.isActive ? t("admin.active") : t("admin.inactive")}
                    </span>
                  </td>
                  <td className={`${ADMIN_TD_CLASS} text-right`}>
                    <button
                      type="button"
                      onClick={() => void toggleActive(reason)}
                      disabled={busyId === reason.id}
                      aria-label={
                        reason.isActive
                          ? t("admin.deactivate", { name: reason.name })
                          : t("admin.activate", { name: reason.name })
                      }
                      className="inline-flex min-h-9 items-center rounded-md border border-border bg-card px-3 font-sans text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                    >
                      {reason.isActive ? t("admin.deactivateShort") : t("admin.activateShort")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminCatalogListLayout>

      <AdminCatalogFormModal
        isOpen={formOpen}
        onClose={() => !submitting && setFormOpen(false)}
        title={t("admin.new")}
        formId={FORM_ID}
        submitting={submitting}
        submitLabel={t("admin.save")}
        cancelLabel={t("admin.cancel")}
      >
        <form id={FORM_ID} className="space-y-5" onSubmit={handleSubmit} noValidate>
          <Input
            id={`${baseId}-name`}
            name="name"
            label={t("admin.name")}
            value={name}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              setName(event.target.value)
              setFormError(null)
            }}
            placeholder=""
            disabled={submitting}
            maxLength={NAME_MAX_LENGTH}
          />
          <fieldset aria-describedby={effectHintId}>
            <legend className="mb-2 block font-sans text-sm font-medium text-foreground">{t("admin.effect")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["Hide", "Label"] as const).map((value) => {
                const id = `${baseId}-effect-${value}`
                const checked = effect === value
                return (
                  <div
                    key={value}
                    className={`rounded-lg border px-3 py-2.5 transition-colors ${
                      checked ? "border-vo-purple bg-vo-purple/5" : "border-border bg-card"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        id={id}
                        type="radio"
                        name={`${baseId}-effect`}
                        value={value}
                        checked={checked}
                        onChange={() => setEffect(value)}
                        disabled={submitting}
                        aria-describedby={`${id}-hint`}
                        className="h-4 w-4 text-vo-purple focus:ring-2 focus:ring-vo-purple"
                      />
                      <label htmlFor={id} className="font-sans text-sm font-medium text-foreground">
                        {value === "Hide" ? t("admin.effectHide") : t("admin.effectLabel")}
                      </label>
                    </div>
                    <p id={`${id}-hint`} className="mt-1 pl-6 font-sans text-xs text-muted-foreground">
                      {value === "Hide" ? t("admin.effectHideHint") : t("admin.effectLabelHint")}
                    </p>
                  </div>
                )
              })}
            </div>
            <span id={effectHintId} className="sr-only">
              {t("admin.description")}
            </span>
          </fieldset>
          <AdminCatalogCheckboxField
            id={`${baseId}-requires-end-date`}
            checked={requiresEndDate}
            onChange={setRequiresEndDate}
            label={t("admin.requiresEndDate")}
            disabled={submitting}
          />
          {formError ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 font-sans text-sm text-destructive"
            >
              {formError}
            </p>
          ) : null}
        </form>
      </AdminCatalogFormModal>

      <Snackbar
        open={snack.open}
        onClose={() => setSnack((cur) => ({ ...cur, open: false }))}
        variant={snack.variant}
        message={snack.message}
      />
    </AdminPageFrame>
  )
}
