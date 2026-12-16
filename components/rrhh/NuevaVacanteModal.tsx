"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2, GripVertical } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { apiClient } from "@/lib/api";
import { listAdminVacancyCatalog } from "@/lib/api/admin-vacancy-catalogs";
import {
  listRecruiterCompanies,
  type RecruiterCompanyOption,
} from "@/lib/api/recruiter-companies";
import { VacancyLocationFields } from "@/components/rrhh/VacancyLocationFields";
import { VacancyAllowedCountriesFields } from "@/components/rrhh/VacancyAllowedCountriesFields";
import {
  appendAllowedCountriesToPayload,
  isAllowedCountriesSelectionValid,
  type VacancyAllowedCountriesSelection,
} from "@/lib/vacancies/allowed-countries";
import { VacancyDataProtectionLawsField } from "@/components/rrhh/VacancyDataProtectionLawsField";
import { VacancyPasteConfirmModal } from "@/components/rrhh/vacancy-paste-confirm-modal";
import { VacancyPublicationSwitch } from "@/components/rrhh/vacancy-publication-switch";
import { appendVacancyLocationToPayload } from "@/lib/vacancies/vacancy-location";
import { listRecruiterDataProtectionLaws } from "@/lib/api/data-protection-laws";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  normalizeDataProtectionLawIds,
  suggestDataProtectionLawIds,
} from "@/lib/vacancies/data-protection-law-suggestion";
import type { VacancyDataProtectionLaw } from "@/lib/vacancies/vacancy-data-protection-laws";
import {
  clipboardPayloadToRequirementRows,
  readVacancyClipboard,
  resolveClipboardCatalogId,
  resolveClipboardCompanyId,
  type VacancyClipboardPayload,
} from "@/lib/vacancies/vacancy-clipboard";
import {
  mapActiveCatalogItemsToOptions,
  type VacancyCatalogSelectOption,
} from "@/lib/vacancy-catalogs";
import { toRequirementStorageKey } from "@/lib/vacancies/format-requirement-key";
import {
  dateInputValueToPresentationDueAtUtc,
  presentationDueAtUtcToDateInputValue,
  suggestPresentationDueAtUtc,
} from "@/lib/vacancies/presentation-due-at";

const REQUIREMENT_SCALE_MIN = 1;
const REQUIREMENT_SCALE_MAX = 10;

export const createEmptyRequirement = () => ({
  id: crypto.randomUUID?.() ?? `req-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  requirementName: "",
  requirementValue: "",
  scale: 5,
});

export default function NuevaVacanteModal({ isOpen, onClose, onSubmit, onSnackbar }) {
  const t = useTranslations("RecruiterPortal.vacancies.form");
  const tLocation = useTranslations("RecruiterPortal.vacancies.location");
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [detalles, setDetalles] = useState("");
  const [salario, setSalario] = useState("");
  const [ventajas, setVentajas] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [allowedCountries, setAllowedCountries] =
    useState<VacancyAllowedCountriesSelection>({
      isOpenToAllCountries: false,
      allowedCountryCodes: [],
    });
  const [vacancyDepartmentId, setVacancyDepartmentId] = useState("");
  const [vacancyModalityId, setVacancyModalityId] = useState("");
  const [vacancyTypeId, setVacancyTypeId] = useState("");
  const [presentationDueDate, setPresentationDueDate] = useState("");
  const [dataProtectionLawIds, setDataProtectionLawIds] = useState<string[]>([]);
  const [lawOptions, setLawOptions] = useState<VacancyDataProtectionLaw[]>([]);
  const [loadingLaws, setLoadingLaws] = useState(false);
  const [lawsLoadError, setLawsLoadError] = useState<string | null>(null);
  const [requerimientos, setRequerimientos] = useState([createEmptyRequirement()]);
  const [isPublished, setIsPublished] = useState(true);
  const [companyOptions, setCompanyOptions] = useState<RecruiterCompanyOption[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [loadingCompanies, setLoadingCompanies] = useState(false);
  const [companyLoadError, setCompanyLoadError] = useState<string | null>(null);
  const [departmentOptions, setDepartmentOptions] = useState<VacancyCatalogSelectOption[]>([]);
  const [modalityOptions, setModalityOptions] = useState<VacancyCatalogSelectOption[]>([]);
  const [typeOptions, setTypeOptions] = useState<VacancyCatalogSelectOption[]>([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [catalogLoadError, setCatalogLoadError] = useState(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [pasteConfirmOpen, setPasteConfirmOpen] = useState(false);
  const companyTouchedRef = useRef(false);
  const lawSelectionTouchedRef = useRef(false);
  const presentationDueTouchedRef = useRef(false);
  const pendingPastePayloadRef = useRef<VacancyClipboardPayload | null>(null);

  useEffect(() => {
    if (!isOpen) return

    let cancelled = false

    const loadCompanies = async () => {
      setLoadingCompanies(true)
      setCompanyLoadError(null)

      try {
        const companies = await listRecruiterCompanies()
        if (cancelled) return

        setCompanyOptions(companies)
        if (!companyTouchedRef.current) {
          setSelectedCompanyId(companies[0]?.id ?? "")
        }
      } catch (error) {
        if (cancelled) return
        setCompanyOptions([])
        if (!companyTouchedRef.current) {
          setSelectedCompanyId("")
        }
        setCompanyLoadError(
          (error as { message?: string })?.message ||
            (error as { detail?: string })?.detail ||
            ""
        )
      } finally {
        if (!cancelled) setLoadingCompanies(false)
      }
    }

    const loadCatalogs = async () => {
      setLoadingCatalogs(true)
      setCatalogLoadError(null)

      try {
        const [departments, modalities, vacancyTypes] = await Promise.all([
          listAdminVacancyCatalog("departments"),
          listAdminVacancyCatalog("modalities"),
          listAdminVacancyCatalog("vacancyTypes"),
        ])

        if (cancelled) return

        setDepartmentOptions(mapActiveCatalogItemsToOptions(departments))
        setModalityOptions(mapActiveCatalogItemsToOptions(modalities))
        setTypeOptions(mapActiveCatalogItemsToOptions(vacancyTypes))
      } catch (error) {
        if (cancelled) return
        setDepartmentOptions([])
        setModalityOptions([])
        setTypeOptions([])
        setCatalogLoadError(
          error?.message ||
            error?.detail ||
            ""
        )
      } finally {
        if (!cancelled) setLoadingCatalogs(false)
      }
    }

    const loadLaws = async () => {
      setLoadingLaws(true)
      setLawsLoadError(null)
      try {
        const laws = await listRecruiterDataProtectionLaws()
        if (cancelled) return
        setLawOptions(laws)
      } catch (error) {
        if (cancelled) return
        setLawOptions([])
        setLawsLoadError(getApiErrorMessage(error))
      } finally {
        if (!cancelled) setLoadingLaws(false)
      }
    }

    void loadCompanies()
    void loadCatalogs()
    void loadLaws()

    return () => {
      cancelled = true
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || lawSelectionTouchedRef.current) return
    setDataProtectionLawIds(suggestDataProtectionLawIds(countryCode, lawOptions))
  }, [isOpen, countryCode, lawOptions])

  useEffect(() => {
    if (!isOpen) {
      setPasteConfirmOpen(false)
      pendingPastePayloadRef.current = null
    }
  }, [isOpen])

  const handleAddRequirement = () => {
    setRequerimientos((prev) => [...prev, createEmptyRequirement()]);
  };

  const handleRemoveRequirement = (id) => {
    setRequerimientos((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (next.length === 0) {
        return [createEmptyRequirement()];
      }
      return next;
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`req-${id}`];
      return next;
    });
  };

  const handleUpdateRequirement = (id, field, value) => {
    setRequerimientos((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              [field]: field === "scale" ? parseInt(value, 10) || 1 : value,
            }
          : r
      )
    );
  };

  const applySuggestedPresentationDue = (typeId: string) => {
    const selected = typeOptions.find((option) => option.id === typeId)
    const slaDays = selected?.presentationSlaDays
    if (slaDays == null || slaDays < 1) return
    setPresentationDueDate(
      presentationDueAtUtcToDateInputValue(suggestPresentationDueAtUtc(slaDays))
    )
  }

  const handleVacancyTypeChange = (nextTypeId: string) => {
    setVacancyTypeId(nextTypeId)
    setErrors((prev) => {
      const next = { ...prev }
      delete next.vacancyType
      return next
    })
    if (!presentationDueTouchedRef.current && nextTypeId !== "") {
      applySuggestedPresentationDue(nextTypeId)
    }
  }

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (!nombre.trim()) {
      nextErrors.nombre = t("validation.nameRequired");
    }
    if (!vacancyTypeId.trim()) {
      nextErrors.vacancyType = t("validation.vacancyTypeRequired");
    }
    if (!presentationDueDate.trim()) {
      nextErrors.presentationDueAt = t("validation.presentationDueAtRequired");
    } else if (!dateInputValueToPresentationDueAtUtc(presentationDueDate)) {
      nextErrors.presentationDueAt = t("validation.presentationDueAtInvalid");
    }
    if (!descripcion.trim()) {
      nextErrors.descripcion = t("validation.descriptionRequired");
    }
    if (!selectedCompanyId.trim()) {
      nextErrors.empresa = t("validation.companyRequired");
    }
    if (!isAllowedCountriesSelectionValid(allowedCountries)) {
      nextErrors.allowedCountries = t("validation.allowedCountriesRequired");
    }
    if (normalizeDataProtectionLawIds(dataProtectionLawIds).length === 0) {
      nextErrors.laws = t("validation.lawsRequired");
    }
    requerimientos.forEach((req) => {
      const hasName = !!req.requirementName.trim();
      const hasValue = !!req.requirementValue.trim();
      if (hasName && !hasValue) {
        nextErrors[`req-value-${req.id}`] = t("validation.requirementValueRequired");
      }
      if (!hasName && hasValue) {
        nextErrors[`req-name-${req.id}`] = t("validation.requirementNameRequired");
      }
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const companyId = selectedCompanyId.trim()
    if (!companyId || companyOptions.length === 0) {
      setErrors((prev) => ({
        ...prev,
        empresa: t("validation.companyRequired"),
      }))
      return
    }

    const validReqs = requerimientos.filter(
      (r) => r.requirementName.trim() && r.requirementValue.trim()
    );

    const requirements = {};
    const attributes = {};

    validReqs.forEach((r) => {
      const key = toRequirementStorageKey(r.requirementName);
      if (key) {
        requirements[key] = r.requirementValue.trim();
        attributes[key] = r.scale / 10;
      }
    });

    const trimmedDetalles = detalles.trim()
    const trimmedSalario = salario.trim()
    const trimmedVentajas = ventajas.trim()

    const payload: Record<string, unknown> = {
      title: nombre.trim(),
      description: descripcion.trim(),
      details: trimmedDetalles || null,
      salary: trimmedSalario || null,
      advantages: trimmedVentajas || null,
      companyId,
      requirements,
      weights: {
        semantic: 0.5,
        attributes,
      },
    };
    appendVacancyLocationToPayload(payload, { countryCode, stateCode });
    appendAllowedCountriesToPayload(payload, allowedCountries);
    payload.vacancyTypeId = vacancyTypeId.trim()
    const presentationDueAtUtc =
      dateInputValueToPresentationDueAtUtc(presentationDueDate)
    if (presentationDueAtUtc) {
      payload.presentationDueAtUtc = presentationDueAtUtc
    }
    if (vacancyDepartmentId) {
      payload.vacancyDepartmentId = vacancyDepartmentId
    }
    if (vacancyModalityId) {
      payload.vacancyModalityId = vacancyModalityId
    }
    payload.dataProtectionLawIds = normalizeDataProtectionLawIds(dataProtectionLawIds)
    if (!isPublished) {
      payload.isPublished = false
    }

    setLoading(true);
    setSubmitError(null);

    try {
      const data = await apiClient.post("/api/recruiter/vacancies", payload);
      handleClose();
      onSubmit?.(data);
    } catch (err) {
      const msg =
        err?.message || err?.detail || t("errors.createFailed")
      setSubmitError(msg)
      onSnackbar?.(msg, "error")
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setNombre("");
    setDescripcion("");
    setDetalles("");
    setSalario("");
    setVentajas("");
    setCountryCode("");
    setStateCode("");
    setVacancyDepartmentId("");
    setVacancyModalityId("");
    setVacancyTypeId("");
    setPresentationDueDate("");
    setDataProtectionLawIds([]);
    lawSelectionTouchedRef.current = false;
    presentationDueTouchedRef.current = false;
    setSelectedCompanyId("");
    setAllowedCountries({ isOpenToAllCountries: false, allowedCountryCodes: [] });
    setRequerimientos([createEmptyRequirement()]);
    setIsPublished(true);
    setErrors({});
    setSubmitError(null);
    companyTouchedRef.current = false;
    setPasteConfirmOpen(false);
    pendingPastePayloadRef.current = null;
    onClose?.();
  };

  const isCreateFormDirty = () => {
    if (nombre.trim() !== "") return true
    if (descripcion.trim() !== "") return true
    if (detalles.trim() !== "") return true
    if (salario.trim() !== "") return true
    if (ventajas.trim() !== "") return true
    if (countryCode.trim() !== "") return true
    if (stateCode.trim() !== "") return true
    if (allowedCountries.isOpenToAllCountries) return true
    if (allowedCountries.allowedCountryCodes.length > 0) return true
    if (vacancyDepartmentId !== "") return true
    if (vacancyModalityId !== "") return true
    if (vacancyTypeId !== "") return true
    if (presentationDueDate !== "") return true
    if (dataProtectionLawIds.length > 0) return true
    if (!isPublished) return true
    return requerimientos.some(
      (req) => req.requirementName.trim() !== "" || req.requirementValue.trim() !== ""
    )
  }

  const applyClipboardPayload = (payload: VacancyClipboardPayload) => {
    setNombre(payload.title)
    setDescripcion(payload.description)
    setDetalles(payload.details)
    setSalario(payload.salary)
    setVentajas(payload.advantages)
    setCountryCode(payload.countryCode)
    setStateCode(payload.stateCode)
    setVacancyDepartmentId(
      resolveClipboardCatalogId(
        payload.vacancyDepartmentId,
        payload.vacancyDepartmentCode,
        payload.vacancyDepartmentName,
        departmentOptions
      )
    )
    setVacancyModalityId(
      resolveClipboardCatalogId(
        payload.vacancyModalityId,
        payload.vacancyModalityCode,
        payload.vacancyModalityName,
        modalityOptions
      )
    )
    const resolvedTypeId = resolveClipboardCatalogId(
      payload.vacancyTypeId ?? "",
      payload.vacancyTypeCode ?? "",
      payload.vacancyTypeName ?? "",
      typeOptions
    )
    setVacancyTypeId(resolvedTypeId)
    const pastedDueAt = String(payload.presentationDueAtUtc ?? "").trim()
    if (pastedDueAt !== "") {
      presentationDueTouchedRef.current = true
      setPresentationDueDate(presentationDueAtUtcToDateInputValue(pastedDueAt))
    } else if (resolvedTypeId !== "") {
      presentationDueTouchedRef.current = false
      applySuggestedPresentationDue(resolvedTypeId)
    }
    const resolvedCompanyId = resolveClipboardCompanyId(
      payload.companyId,
      payload.companyName,
      companyOptions
    )
    if (resolvedCompanyId) {
      companyTouchedRef.current = true
      setSelectedCompanyId(resolvedCompanyId)
    }
    setRequerimientos(clipboardPayloadToRequirementRows(payload.requirements))
    lawSelectionTouchedRef.current = true
    setDataProtectionLawIds(normalizeDataProtectionLawIds(payload.dataProtectionLawIds))
    setErrors({})
    onSnackbar?.(t("toasts.pasted"), "success")
  }

  const handleRequestPaste = async () => {
    const payload = await readVacancyClipboard()
    if (!payload) {
      onSnackbar?.(t("toasts.pasteEmpty"), "error")
      return
    }
    if (isCreateFormDirty()) {
      pendingPastePayloadRef.current = payload
      setPasteConfirmOpen(true)
      return
    }
    applyClipboardPayload(payload)
  }

  const handleConfirmPaste = () => {
    const payload = pendingPastePayloadRef.current
    pendingPastePayloadRef.current = null
    setPasteConfirmOpen(false)
    if (!payload) return
    applyClipboardPayload(payload)
  }

  const handleCancelPaste = () => {
    pendingPastePayloadRef.current = null
    setPasteConfirmOpen(false)
  }

  const footer = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handleRequestPaste}
        disabled={loading}
        aria-label={t("actions.pasteAria")}
        className="mr-auto"
      >
        {t("actions.paste")}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={handleClose}
        disabled={loading}
        aria-label={t("actions.cancel")}
      >
        {t("actions.cancel")}
      </Button>
      <Button
        type="submit"
        form="nueva-vacante-form"
        aria-label={t("actions.submit")}
        disabled={loading}
        loading={loading}
      >
        {t("actions.submit")}
      </Button>
    </>
  );

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("title")}
      footer={footer}
      size="lg"
      closeOnOverlayClick={!pasteConfirmOpen}
      closeOnEscape={!pasteConfirmOpen}
    >
      <form
        id="nueva-vacante-form"
        onSubmit={handleSubmit}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <label
            htmlFor="vacante-nombre"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.name.label")} <span className="text-vo-pink">*</span>
          </label>
          <input
            id="vacante-nombre"
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={t("fields.name.placeholder")}
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
            aria-invalid={!!errors.nombre}
            aria-describedby={errors.nombre ? "nombre-error" : undefined}
          />
          {errors.nombre && (
            <p id="nombre-error" className="font-sans text-sm text-vo-pink" role="alert">
              {errors.nombre}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="vacante-descripcion"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.description.label")} <span className="text-vo-pink">*</span>
          </label>
          <textarea
            id="vacante-descripcion"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder={t("fields.description.placeholder")}
            rows={4}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 min-h-[100px]"
            aria-invalid={!!errors.descripcion}
            aria-describedby={errors.descripcion ? "descripcion-error" : undefined}
          />
          {errors.descripcion && (
            <p id="descripcion-error" className="font-sans text-sm text-vo-pink" role="alert">
              {errors.descripcion}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="vacante-detalles"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.details.label")}
          </label>
          <textarea
            id="vacante-detalles"
            value={detalles}
            onChange={(e) => setDetalles(e.target.value)}
            placeholder={t("fields.details.placeholder")}
            rows={3}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 min-h-[80px]"
            aria-label={t("fields.details.label")}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="vacante-salario"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.salary.label")}
          </label>
          <input
            id="vacante-salario"
            type="text"
            value={salario}
            onChange={(e) => setSalario(e.target.value)}
            placeholder={t("fields.salary.placeholder")}
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t("fields.salary.ariaLabel")}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="vacante-ventajas"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.advantages.label")}
          </label>
          <textarea
            id="vacante-ventajas"
            value={ventajas}
            onChange={(e) => setVentajas(e.target.value)}
            placeholder={t("fields.advantages.placeholder")}
            rows={3}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 min-h-[80px]"
            aria-label={t("fields.advantages.label")}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="vacante-cliente"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.client.label")} <span className="text-vo-pink">*</span>
          </label>
          <select
            id="vacante-cliente"
            value={selectedCompanyId}
            onChange={(e) => {
              companyTouchedRef.current = true
              setSelectedCompanyId(e.target.value)
            }}
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t("fields.client.ariaLabel")}
            aria-invalid={!!errors.empresa}
            aria-describedby={errors.empresa ? "empresa-error" : undefined}
            disabled={loading || loadingCompanies}
          >
            {companyOptions.length === 0 ? (
              <option value="" disabled>
                {loadingCompanies
                  ? t("fields.client.loading")
                  : t("fields.client.empty")}
              </option>
            ) : (
              companyOptions.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))
            )}
          </select>
          {errors.empresa ? (
            <p id="empresa-error" className="font-sans text-sm text-vo-pink" role="alert">
              {errors.empresa}
            </p>
          ) : null}
        </div>

        {companyLoadError !== null ? (
          <div
            className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 font-sans text-sm text-amber-800"
            role="status"
          >
            {companyLoadError || t("errors.companiesLoadFailed")} {t("errors.companiesLoadFallbackSuffix")}
          </div>
        ) : null}

        <VacancyLocationFields
          countryCode={countryCode}
          stateCode={stateCode}
          onChange={({ countryCode: nextCountryCode, stateCode: nextStateCode }) => {
            setCountryCode(nextCountryCode)
            setStateCode(nextStateCode)
            // Suggest the location country as an allowed country; the user can remove it.
            if (nextCountryCode && nextCountryCode !== countryCode) {
              setAllowedCountries((prev) =>
                prev.isOpenToAllCountries ||
                prev.allowedCountryCodes.includes(nextCountryCode)
                  ? prev
                  : {
                      ...prev,
                      allowedCountryCodes: [...prev.allowedCountryCodes, nextCountryCode],
                    }
              )
            }
          }}
          countrySelectId="vacante-pais"
          stateSelectId="vacante-estado"
          countryLabel={t("fields.country.label")}
          stateLabel={t("fields.state.label")}
          helperText={t("fields.locationHelper")}
          unspecifiedLabel={tLocation("unspecified")}
          loadCountriesErrorLabel={tLocation("loadCountriesError")}
          loadStatesErrorLabel={tLocation("loadStatesError")}
          disabled={loading}
        />

        <VacancyAllowedCountriesFields
          idPrefix="vacante-allowed-countries"
          value={allowedCountries}
          onChange={(next) => {
            setAllowedCountries(next)
            setErrors((prev) => {
              const rest = { ...prev }
              delete rest.allowedCountries
              return rest
            })
          }}
          error={errors.allowedCountries}
          disabled={loading}
        />

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="vacante-type"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("fields.vacancyType.label")}
            </label>
            <select
              id="vacante-type"
              value={vacancyTypeId}
              onChange={(e) => handleVacancyTypeChange(e.target.value)}
              required
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t("fields.vacancyType.ariaLabel")}
              aria-invalid={Boolean(errors.vacancyType)}
              aria-describedby={errors.vacancyType ? "vacante-type-error" : undefined}
              disabled={loading || loadingCatalogs}
            >
              <option value="">{t("fields.vacancyType.placeholder")}</option>
              {typeOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.displayName}
                </option>
              ))}
            </select>
            {errors.vacancyType ? (
              <p id="vacante-type-error" className="font-sans text-sm text-vo-pink" role="alert">
                {errors.vacancyType}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="vacante-presentation-due"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("fields.presentationDueAt.label")}
            </label>
            <input
              id="vacante-presentation-due"
              type="date"
              value={presentationDueDate}
              onChange={(e) => {
                presentationDueTouchedRef.current = true
                setPresentationDueDate(e.target.value)
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next.presentationDueAt
                  return next
                })
              }}
              required
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t("fields.presentationDueAt.ariaLabel")}
              aria-invalid={Boolean(errors.presentationDueAt)}
              aria-describedby={
                errors.presentationDueAt
                  ? "vacante-presentation-due-error"
                  : "vacante-presentation-due-helper"
              }
              disabled={loading}
            />
            <p
              id="vacante-presentation-due-helper"
              className="font-sans text-xs text-muted-foreground"
            >
              {t("fields.presentationDueAt.helper")}
            </p>
            {errors.presentationDueAt ? (
              <p
                id="vacante-presentation-due-error"
                className="font-sans text-sm text-vo-pink"
                role="alert"
              >
                {errors.presentationDueAt}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="vacante-department"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("fields.department.label")}
            </label>
            <select
              id="vacante-department"
              value={vacancyDepartmentId}
              onChange={(e) => setVacancyDepartmentId(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t("fields.department.ariaLabel")}
              disabled={loading || loadingCatalogs}
            >
              <option value="">{t("fields.unspecifiedOption")}</option>
              {departmentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.displayName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="vacante-modality"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("fields.modality.label")}
            </label>
            <select
              id="vacante-modality"
              value={vacancyModalityId}
              onChange={(e) => setVacancyModalityId(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t("fields.modality.ariaLabel")}
              disabled={loading || loadingCatalogs}
            >
              <option value="">{t("fields.unspecifiedOption")}</option>
              {modalityOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <VacancyDataProtectionLawsField
          laws={lawOptions}
          selectedIds={dataProtectionLawIds}
          onChange={(ids) => {
            lawSelectionTouchedRef.current = true
            setDataProtectionLawIds(ids)
          }}
          legend={t("fields.dataProtectionLaws.label")}
          helper={t("fields.dataProtectionLaws.helper")}
          placeholder={t("fields.dataProtectionLaws.placeholder")}
          emptyLabel={t("fields.dataProtectionLaws.empty")}
          inactiveLabel={t("fields.dataProtectionLaws.inactive")}
          loadingLabel={t("fields.dataProtectionLaws.loading")}
          loadErrorLabel={t("fields.dataProtectionLaws.loadFailed")}
          loading={loadingLaws}
          loadError={lawsLoadError}
          error={errors.laws}
          errorId="vacante-laws-error"
          disabled={loading}
        />

        {catalogLoadError !== null ? (
          <div
            className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 font-sans text-sm text-amber-800"
            role="status"
          >
            {catalogLoadError || t("errors.catalogsLoadFailed")} {t("errors.catalogsLoadFallbackSuffix")}
          </div>
        ) : null}

        <VacancyPublicationSwitch
          checked={isPublished}
          onCheckedChange={setIsPublished}
          label={t("fields.isPublished.label")}
          description={t("fields.isPublished.helper")}
          disabled={loading}
        />

        {submitError && (
          <div
            className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 font-sans text-sm text-destructive"
            role="alert"
          >
            {submitError}
          </div>
        )}

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <label className="font-sans text-sm font-medium text-foreground">
              {t("fields.requirements.label")}
            </label>
            <button
              type="button"
              onClick={handleAddRequirement}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/10 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
              aria-label={t("actions.addRequirementAria")}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {t("actions.add")}
            </button>
          </div>

          <div className="flex flex-col gap-3 max-h-[280px] overflow-y-auto pr-1">
            {requerimientos.map((req, index) => (
              <div
                key={req.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
              >
                <div className="flex items-start gap-2">
                  <div
                    className="mt-2 shrink-0 text-muted-foreground"
                    aria-hidden
                  >
                    <GripVertical className="h-4 w-4" />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                    <div className="flex-1 space-y-1">
                      <input
                        type="text"
                        value={req.requirementName}
                        onChange={(e) =>
                          handleUpdateRequirement(req.id, "requirementName", e.target.value)
                        }
                        placeholder={t("fields.requirements.namePlaceholder")}
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent"
                        aria-label={t("fields.requirements.nameAria", { index: index + 1 })}
                      />
                      {errors[`req-name-${req.id}`] && (
                        <p className="font-sans text-xs text-vo-pink" role="alert">
                          {errors[`req-name-${req.id}`]}
                        </p>
                      )}
                    </div>
                    <div className="flex-1 space-y-1">
                      <input
                        type="text"
                        value={req.requirementValue}
                        onChange={(e) =>
                          handleUpdateRequirement(req.id, "requirementValue", e.target.value)
                        }
                        placeholder={t("fields.requirements.valuePlaceholder")}
                        className="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent"
                        aria-label={t("fields.requirements.valueAria", { index: index + 1 })}
                      />
                      {errors[`req-value-${req.id}`] && (
                        <p className="font-sans text-xs text-vo-pink" role="alert">
                          {errors[`req-value-${req.id}`]}
                        </p>
                      )}
                    </div>
                    <div className="flex min-w-[140px] flex-col gap-1 sm:shrink-0">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`scale-${req.id}`}
                          className="font-sans text-xs text-muted-foreground"
                        >
                          {t("fields.requirements.importanceLabel")}
                        </label>
                        <span className="font-sans text-xs font-medium text-foreground tabular-nums">
                          {req.scale}
                        </span>
                      </div>
                      <input
                        id={`scale-${req.id}`}
                        type="range"
                        min={REQUIREMENT_SCALE_MIN}
                        max={REQUIREMENT_SCALE_MAX}
                        value={req.scale}
                        onChange={(e) =>
                          handleUpdateRequirement(req.id, "scale", e.target.value)
                        }
                        className="h-2 w-full cursor-pointer accent-vo-purple"
                        aria-label={t("fields.requirements.scaleAria", { index: index + 1 })}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRequirement(req.id)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus:outline-none focus:ring-2 focus:ring-vo-purple"
                      aria-label={t("fields.requirements.removeAria", { index: index + 1 })}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="font-sans text-xs text-muted-foreground">
            {t("fields.requirements.helper")}
          </p>
        </div>
      </form>
    </Modal>
    <VacancyPasteConfirmModal
      isOpen={pasteConfirmOpen}
      onClose={handleCancelPaste}
      onConfirm={handleConfirmPaste}
      overlayZIndexClass="z-[100]"
    />
    </>
  );
}
