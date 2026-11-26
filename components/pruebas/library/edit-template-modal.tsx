"use client"

import { useEffect, useId, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"

import {
  LIBRARY_CONTROL_CLASS,
  LIBRARY_LABEL_CLASS,
} from "@/components/pruebas/library/library-styles"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import {
  TEMPLATE_LANGUAGES,
  TEMPLATE_SENIORITIES,
  resolveTemplateErrorMessage,
  updateAssessmentTemplate,
} from "@/lib/api/recruiter-assessments-templates"
import type { AssessmentTestView } from "@/lib/api/recruiter-assessments-tests"

interface EditTemplateModalProps {
  template: AssessmentTestView | null
  onClose: () => void
  onUpdated: (template: AssessmentTestView) => void
}

interface EditTemplateForm {
  title: string
  description: string
  area: string
  roleTitle: string
  seniority: string
  language: string
}

export function EditTemplateModal({
  template,
  onClose,
  onUpdated,
}: EditTemplateModalProps) {
  const t = useTranslations("PruebasPortal.library")
  const formId = useId()
  const [form, setForm] = useState<EditTemplateForm | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setForm(template ? formFromTemplate(template) : null)
    setError(null)
  }, [template])

  const patchForm = (patch: Partial<EditTemplateForm>) =>
    setForm((current) => (current ? { ...current, ...patch } : current))

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!template || !form || isSubmitting) return
    const patch = buildPatch(formFromTemplate(template), form)
    if (Object.keys(patch).length === 0) {
      onClose()
      return
    }
    setIsSubmitting(true)
    setError(null)
    try {
      onUpdated(await updateAssessmentTemplate(template.id, patch))
    } catch (caught) {
      setError(resolveTemplateErrorMessage(caught, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={template !== null}
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      title={t("edit.title")}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t("edit.cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={isSubmitting}
            disabled={!form?.title.trim()}
          >
            {t("edit.submit")}
          </Button>
        </>
      }
    >
      {form ? (
        <form
          id={formId}
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-title`} className={LIBRARY_LABEL_CLASS}>
              {t("edit.fieldTitle")}
            </label>
            <input
              id={`${formId}-title`}
              type="text"
              required
              maxLength={200}
              className={LIBRARY_CONTROL_CLASS}
              value={form.title}
              onChange={(event) => patchForm({ title: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-desc`} className={LIBRARY_LABEL_CLASS}>
              {t("edit.fieldDescription")}
            </label>
            <textarea
              id={`${formId}-desc`}
              rows={3}
              className="w-full rounded-md border border-border bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
              value={form.description}
              onChange={(event) =>
                patchForm({ description: event.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${formId}-area`} className={LIBRARY_LABEL_CLASS}>
                {t("edit.area")}
              </label>
              <input
                id={`${formId}-area`}
                type="text"
                maxLength={120}
                className={LIBRARY_CONTROL_CLASS}
                value={form.area}
                onChange={(event) => patchForm({ area: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${formId}-role`} className={LIBRARY_LABEL_CLASS}>
                {t("edit.roleTitle")}
              </label>
              <input
                id={`${formId}-role`}
                type="text"
                maxLength={120}
                className={LIBRARY_CONTROL_CLASS}
                value={form.roleTitle}
                onChange={(event) =>
                  patchForm({ roleTitle: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${formId}-level`} className={LIBRARY_LABEL_CLASS}>
                {t("edit.seniority")}
              </label>
              <select
                id={`${formId}-level`}
                className={LIBRARY_CONTROL_CLASS}
                value={form.seniority}
                onChange={(event) =>
                  patchForm({ seniority: event.target.value })
                }
              >
                <option value="">{t("edit.none")}</option>
                {TEMPLATE_SENIORITIES.map((level) => (
                  <option key={level} value={level}>
                    {t(`seniority.${level}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${formId}-lang`} className={LIBRARY_LABEL_CLASS}>
                {t("edit.language")}
              </label>
              <select
                id={`${formId}-lang`}
                className={LIBRARY_CONTROL_CLASS}
                value={form.language}
                onChange={(event) =>
                  patchForm({ language: event.target.value })
                }
              >
                <option value="">{t("edit.none")}</option>
                {TEMPLATE_LANGUAGES.map((code) => (
                  <option key={code} value={code}>
                    {t(`language.${code}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error ? (
            <p role="alert" className="font-sans text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </Modal>
  )
}

function formFromTemplate(template: AssessmentTestView): EditTemplateForm {
  return {
    title: template.title === "—" ? "" : template.title,
    description: template.description,
    area: template.area ?? "",
    roleTitle: template.roleTitle ?? "",
    seniority: template.seniority ?? "",
    language: (template.language ?? "").toLowerCase(),
  }
}

/** PATCH semantics: only changed, non-empty fields are sent. */
function buildPatch(
  original: EditTemplateForm,
  next: EditTemplateForm,
): Partial<EditTemplateForm> {
  const patch: Partial<EditTemplateForm> = {}
  for (const key of Object.keys(next) as Array<keyof EditTemplateForm>) {
    const value = next[key].trim()
    if (value !== "" && value !== original[key].trim()) {
      patch[key] = value
    }
  }
  return patch
}
