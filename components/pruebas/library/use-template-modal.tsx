"use client"

import { useEffect, useId, useMemo, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"

import {
  LIBRARY_CONTROL_CLASS,
  LIBRARY_LABEL_CLASS,
} from "@/components/pruebas/library/library-styles"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import { SearchableSelect } from "@/components/ui/searchable-select"
import {
  resolveTemplateErrorMessage,
  applyAssessmentTemplate,
} from "@/lib/api/recruiter-assessments-templates"
import { publishAssessmentTestLinked } from "@/lib/api/recruiter-assessments-tests"
import type { AssessmentTestView } from "@/lib/api/recruiter-assessments-tests"
import {
  listRecruiterCompanies,
  type RecruiterCompanyOption,
} from "@/lib/api/recruiter-companies"
import { getAssessmentLinksCatalog } from "@/lib/api/recruiter-assessments-links"
import { isIpipCatalogTemplate } from "@/lib/pruebas/ipip"

interface UseTemplateModalProps {
  template: AssessmentTestView | null
  onClose: () => void
  /**
   * Receives the id of the new copy. `linked` is true when it was already
   * published and linked. `linkVacancyId` is set for IPIP copies: they open
   * the editor and publish + link to that vacancy when saved.
   */
  onUsed: (
    newTestId: string,
    result?: { linked: boolean; linkVacancyId?: string },
  ) => void
}

interface VacancyOption {
  id: string
  title: string
  companyId: string
}

export function UseTemplateModal({
  template,
  onClose,
  onUsed,
}: UseTemplateModalProps) {
  const t = useTranslations("PruebasPortal.library")
  const formId = useId()

  const [companies, setCompanies] = useState<RecruiterCompanyOption[]>([])
  const [companyId, setCompanyId] = useState("")
  const [vacancies, setVacancies] = useState<VacancyOption[]>([])
  const [vacancyId, setVacancyId] = useState("")
  const [vacanciesFailed, setVacanciesFailed] = useState(false)
  const [isLoadingVacancies, setIsLoadingVacancies] = useState(false)
  const [companiesFailed, setCompaniesFailed] = useState(false)
  const [title, setTitle] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const templateId = template?.id ?? null
  const showCompany = companies.length > 1
  const needsCompanyFirst = showCompany && !companyId
  const vacancyOptions = useMemo(
    () =>
      vacancies.map((vacancy) => ({
        value: vacancy.id,
        label: vacancy.title,
      })),
    [vacancies],
  )

  useEffect(() => {
    if (!templateId) return
    setCompanyId("")
    setVacancyId("")
    setVacancies([])
    setTitle("")
    setError(null)
    setCompaniesFailed(false)
    let cancelled = false
    listRecruiterCompanies()
      .then((rows) => {
        if (!cancelled) setCompanies(rows.filter((row) => row.isActive))
      })
      .catch(() => {
        if (cancelled) return
        setCompanies([])
        setCompaniesFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [templateId])

  useEffect(() => {
    if (!templateId) return
    // With several companies the vacancy list is scoped to the chosen one.
    if (showCompany && !companyId) {
      setVacancies([])
      return
    }
    let cancelled = false
    setVacanciesFailed(false)
    setIsLoadingVacancies(true)
    // Mismo catálogo que Vinculaciones: solo vacantes activas y abiertas (`linkable`),
    // porque publicar y vincular a una cerrada la rechaza el backend.
    getAssessmentLinksCatalog()
      .then((result) => {
        if (cancelled) return
        setVacancies(
          result.vacancies
            .filter(
              (vacancy) =>
                vacancy.linkable && (!companyId || vacancy.companyId === companyId),
            )
            .map((vacancy) => ({
              id: vacancy.id,
              title: vacancy.title,
              companyId: vacancy.companyId,
            }))
            .sort((a, b) => a.title.localeCompare(b.title)),
        )
      })
      .catch(() => {
        if (cancelled) return
        setVacancies([])
        setVacanciesFailed(true)
      })
      .finally(() => {
        if (!cancelled) setIsLoadingVacancies(false)
      })
    return () => {
      cancelled = true
    }
  }, [templateId, showCompany, companyId])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!template || isSubmitting) return
    setIsSubmitting(true)
    setError(null)
    try {
      const detail = await applyAssessmentTemplate(template.id, {
        ownerCompanyId: companyId,
        vacancyId,
        title,
      })
      if (vacancyId && !isIpipCatalogTemplate(template)) {
        try {
          await publishAssessmentTestLinked(detail.test.id)
        } catch {
          /* La copia ya existe como borrador: se abre en el editor para publicarla/vincularla ahí. */
        }
      }
      // IPIP + vacancy: the copy stays a draft; the editor publishes and links it on save.
      if (vacancyId && isIpipCatalogTemplate(template)) {
        onUsed(detail.test.id, { linked: false, linkVacancyId: vacancyId })
        return
      }
      onUsed(detail.test.id)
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
      title={t("use.title")}
      description={t("use.description")}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t("use.cancel")}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={isSubmitting}
            disabled={needsCompanyFirst}
          >
            {t("use.submit")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => void handleSubmit(event)}
        className="flex flex-col gap-4"
      >
        {showCompany ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-company`} className={LIBRARY_LABEL_CLASS}>
              {t("use.company")}
            </label>
            <select
              id={`${formId}-company`}
              className={LIBRARY_CONTROL_CLASS}
              value={companyId}
              onChange={(event) => {
                setCompanyId(event.target.value)
                setVacancyId("")
              }}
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

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-vacancy`} className={LIBRARY_LABEL_CLASS}>
            {t("use.vacancy")}
          </label>
          <SearchableSelect
            id={`${formId}-vacancy`}
            testId="use-template-vacancy"
            value={vacancyId}
            disabled={needsCompanyFirst}
            placeholder={t("use.vacancyNone")}
            emptyFilterLabel={t("use.vacancyNoResults")}
            openOptionsLabel={t("use.openOptions")}
            options={vacancyOptions}
            onChange={(next) => {
              setVacancyId(next)
              // The vacancy decides the owner company, so keep both in sync.
              const picked = vacancies.find((vacancy) => vacancy.id === next)
              if (picked?.companyId) setCompanyId(picked.companyId)
            }}
          />
          {vacancyId ? (
            <button
              type="button"
              onClick={() => setVacancyId("")}
              className="w-fit font-sans text-xs font-medium text-emerald-800 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
            >
              {t("use.clearVacancy")}
            </button>
          ) : null}
          {needsCompanyFirst ? (
            <p className="font-sans text-xs text-muted-foreground">
              {t("use.vacancyNeedsCompany")}
            </p>
          ) : vacanciesFailed || companiesFailed ? (
            <p role="alert" className="font-sans text-xs text-red-700">
              {t("use.loadError")}
            </p>
          ) : isLoadingVacancies ? (
            <p role="status" className="font-sans text-xs text-muted-foreground">
              {t("use.vacanciesLoading")}
            </p>
          ) : vacancies.length === 0 ? (
            <p className="font-sans text-xs text-muted-foreground">
              {t("use.vacancyEmpty")}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-title`} className={LIBRARY_LABEL_CLASS}>
            {t("use.titleLabel")}
          </label>
          <input
            id={`${formId}-title`}
            type="text"
            maxLength={200}
            className={LIBRARY_CONTROL_CLASS}
            placeholder={template?.title ?? ""}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <p className="font-sans text-xs text-muted-foreground">
            {t("use.titleHint")}
          </p>
        </div>

        {error ? (
          <p role="alert" className="font-sans text-sm text-red-700">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}
