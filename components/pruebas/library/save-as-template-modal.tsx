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
  saveAssessmentAsTemplate,
} from "@/lib/api/recruiter-assessments-templates"
import type { AssessmentTestView } from "@/lib/api/recruiter-assessments-tests"
import {
  listRecruiterCompanies,
  type RecruiterCompanyOption,
} from "@/lib/api/recruiter-companies"

interface SaveAsTemplateModalProps {
  isOpen: boolean
  test: AssessmentTestView
  isAdmin: boolean
  onClose: () => void
  onSaved: () => void
}

export function SaveAsTemplateModal({
  isOpen,
  test,
  isAdmin,
  onClose,
  onSaved,
}: SaveAsTemplateModalProps) {
  const t = useTranslations("PruebasPortal.library")
  const formId = useId()

  const [companies, setCompanies] = useState<RecruiterCompanyOption[]>([])
  const [title, setTitle] = useState("")
  const [companyId, setCompanyId] = useState("")
  const [area, setArea] = useState("")
  const [roleTitle, setRoleTitle] = useState("")
  const [seniority, setSeniority] = useState("")
  const [language, setLanguage] = useState("")
  const [isCatalog, setIsCatalog] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setTitle(test.title === "—" ? "" : test.title)
    setCompanyId(test.companyId ?? "")
    setArea(test.area ?? "")
    setRoleTitle(test.roleTitle ?? "")
    setSeniority(test.seniority ?? "")
    setLanguage((test.language ?? "").toLowerCase())
    setIsCatalog(false)
    setError(null)
    let cancelled = false
    listRecruiterCompanies()
      .then((rows) => {
        if (!cancelled) setCompanies(rows.filter((row) => row.isActive))
      })
      .catch(() => {
        if (!cancelled) setCompanies([])
      })
    return () => {
      cancelled = true
    }
  }, [isOpen, test])

  const showCompany = companies.length > 1 && !isCatalog

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (isSubmitting || !title.trim()) return
    setIsSubmitting(true)
    setError(null)
    try {
      await saveAssessmentAsTemplate(test.id, {
        title,
        ownerCompanyId: isCatalog ? undefined : companyId,
        catalogTemplate: isAdmin && isCatalog ? true : undefined,
        area,
        roleTitle,
        seniority,
        language,
      })
      onSaved()
    } catch (caught) {
      setError(resolveTemplateErrorMessage(caught, t))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
      title={t("saveAs.title")}
      description={t("saveAs.description")}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t("saveAs.cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={isSubmitting}
            disabled={!title.trim()}
          >
            {t("saveAs.submit")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => void handleSubmit(event)}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-title`} className={LIBRARY_LABEL_CLASS}>
            {t("saveAs.fieldTitle")}
          </label>
          <input
            id={`${formId}-title`}
            type="text"
            required
            maxLength={200}
            className={LIBRARY_CONTROL_CLASS}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        {showCompany ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-company`} className={LIBRARY_LABEL_CLASS}>
              {t("saveAs.company")}
            </label>
            <select
              id={`${formId}-company`}
              className={LIBRARY_CONTROL_CLASS}
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
            >
              <option value="">{t("use.companyPlaceholder")}</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-area`} className={LIBRARY_LABEL_CLASS}>
              {t("saveAs.area")}
            </label>
            <input
              id={`${formId}-area`}
              type="text"
              maxLength={120}
              className={LIBRARY_CONTROL_CLASS}
              value={area}
              onChange={(event) => setArea(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-role`} className={LIBRARY_LABEL_CLASS}>
              {t("saveAs.roleTitle")}
            </label>
            <input
              id={`${formId}-role`}
              type="text"
              maxLength={120}
              className={LIBRARY_CONTROL_CLASS}
              value={roleTitle}
              onChange={(event) => setRoleTitle(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-level`} className={LIBRARY_LABEL_CLASS}>
              {t("saveAs.seniority")}
            </label>
            <select
              id={`${formId}-level`}
              className={LIBRARY_CONTROL_CLASS}
              value={seniority}
              onChange={(event) => setSeniority(event.target.value)}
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
              {t("saveAs.language")}
            </label>
            <select
              id={`${formId}-lang`}
              className={LIBRARY_CONTROL_CLASS}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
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

        {isAdmin ? (
          <label className="flex min-h-11 items-center gap-3 font-sans text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4 accent-emerald-700"
              checked={isCatalog}
              onChange={(event) => setIsCatalog(event.target.checked)}
            />
            {t("saveAs.catalog")}
          </label>
        ) : null}

        {error ? (
          <p role="alert" className="font-sans text-sm text-red-700">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}
