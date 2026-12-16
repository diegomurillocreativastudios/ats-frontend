"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"

import { TextAreaField, TextField } from "@/components/pruebas/wizard/wizard-fields"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import {
  VALID_LEVEL_COMBINATIONS,
  type ManualTraitInput,
  type ProfileLimits,
  type PsychometricExpectedLevel,
  type PsychometricProfileFieldError,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"
import { emptyTrait, fieldErrorKey, indexFieldErrors } from "@/lib/pruebas/psychometric-profile"
import { useLevelsLabel } from "./use-levels-label"

export interface ManualEditorInitial {
  description: string
  traits: readonly ManualTraitInput[]
}

export interface PsychometricProfileManualEditorProps {
  isOpen: boolean
  initial: ManualEditorInitial
  limits: ProfileLimits
  isSaving: boolean
  /** Errores por campo del último intento (rutas `traits[i].name`, `description`…). */
  fieldErrors: readonly PsychometricProfileFieldError[]
  onSave: (input: { description: string; traits: ManualTraitInput[] }) => void
  onClose: () => void
}

interface EditableTrait extends ManualTraitInput {
  /** Identidad estable en la lista (la `key` del back está vacía en rasgos nuevos). */
  uid: string
}

let uidCounter = 0
function nextUid(): string {
  uidCounter += 1
  return `trait-${uidCounter}`
}

function levelsValue(levels: readonly PsychometricExpectedLevel[]): string {
  return levels.join(",")
}

/** Edición manual del borrador (sin IA): descripción y rasgos con su nivel esperado. */
export function PsychometricProfileManualEditor({
  isOpen,
  initial,
  limits,
  isSaving,
  fieldErrors,
  onSave,
  onClose,
}: PsychometricProfileManualEditorProps) {
  const t = useTranslations("PsychometricProfile.manual")
  const tFieldErrors = useTranslations("PsychometricProfile.fieldErrors")
  const levelsLabel = useLevelsLabel()
  const [description, setDescription] = useState(initial.description)
  const [traits, setTraits] = useState<EditableTrait[]>(() =>
    initial.traits.map((trait) => ({ ...trait, uid: nextUid() })),
  )
  const errors = useMemo(() => indexFieldErrors(fieldErrors), [fieldErrors])
  const errorFor = (path: string): string | undefined => {
    const found = errors.get(path)
    return found ? tFieldErrors(fieldErrorKey(found), { max: limits.maxTraits }) : undefined
  }

  const updateTrait = (uid: string, patch: Partial<ManualTraitInput>) =>
    setTraits((current) => current.map((trait) => (trait.uid === uid ? { ...trait, ...patch } : trait)))

  const canAddTrait = traits.length < limits.maxTraits
  const canSave = description.trim() !== "" && traits.length > 0 && traits.every((trait) => trait.name.trim() !== "")

  const submit = () =>
    onSave({
      description: description.trim(),
      traits: traits.map((trait) => ({
        key: trait.key,
        name: trait.name.trim(),
        expectedLevels: trait.expectedLevels,
        description: trait.description?.trim() || null,
        rationale: trait.rationale?.trim() || null,
      })),
    })

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("title")}
      description={t("description")}
      size="lg"
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t("cancel")}
          </Button>
          <Button onClick={submit} loading={isSaving} disabled={!canSave || isSaving}>
            {t("save")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <TextAreaField
          id="psychometric-manual-description"
          label={t("descriptionLabel")}
          value={description}
          onChange={setDescription}
          rows={3}
          maxLength={limits.descriptionMaxLength}
          showCount
          error={errorFor("description")}
        />
        {errorFor("traits") ? (
          <p role="alert" className="font-sans text-xs text-destructive">
            {errorFor("traits")}
          </p>
        ) : null}
        <ul className="flex flex-col gap-4">
          {traits.map((trait, index) => {
            const base = `traits[${index}]`
            const levelsError = errorFor(`${base}.expectedLevels`)
            return (
              <li key={trait.uid} className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4">
                <TextField
                  id={`psychometric-trait-name-${trait.uid}`}
                  label={t("traitName")}
                  value={trait.name}
                  onChange={(value) => updateTrait(trait.uid, { name: value })}
                  maxLength={limits.traitNameMaxLength}
                  error={errorFor(`${base}.name`) ?? errorFor(`${base}.key`)}
                />
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`psychometric-trait-levels-${trait.uid}`}
                    className="font-sans text-sm font-medium text-foreground"
                  >
                    {t("traitLevels")}
                  </label>
                  <select
                    id={`psychometric-trait-levels-${trait.uid}`}
                    value={levelsValue(trait.expectedLevels)}
                    onChange={(event) =>
                      updateTrait(trait.uid, {
                        expectedLevels: event.target.value.split(",") as PsychometricExpectedLevel[],
                      })
                    }
                    aria-invalid={levelsError ? "true" : "false"}
                    className="glass-input h-10 w-full rounded-md border border-border px-3 font-sans text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                  >
                    {VALID_LEVEL_COMBINATIONS.map((combo) => (
                      <option key={levelsValue(combo)} value={levelsValue(combo)}>
                        {levelsLabel(combo)}
                      </option>
                    ))}
                  </select>
                  {levelsError ? <p className="font-sans text-xs text-destructive">{levelsError}</p> : null}
                </div>
                <TextAreaField
                  id={`psychometric-trait-description-${trait.uid}`}
                  label={t("traitDescription")}
                  value={trait.description ?? ""}
                  onChange={(value) => updateTrait(trait.uid, { description: value })}
                  rows={2}
                  maxLength={limits.traitTextMaxLength}
                  error={errorFor(`${base}.description`)}
                />
                <TextAreaField
                  id={`psychometric-trait-rationale-${trait.uid}`}
                  label={t("traitRationale")}
                  value={trait.rationale ?? ""}
                  onChange={(value) => updateTrait(trait.uid, { rationale: value })}
                  rows={2}
                  maxLength={limits.traitTextMaxLength}
                  error={errorFor(`${base}.rationale`)}
                />
                <div>
                  <Button
                    variant="ghost"
                    className="px-3 py-2"
                    disabled={traits.length <= 1}
                    onClick={() => setTraits((current) => current.filter((item) => item.uid !== trait.uid))}
                  >
                    {t("removeTrait")}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
        <div>
          <Button
            variant="outline"
            disabled={!canAddTrait}
            onClick={() => setTraits((current) => [...current, { ...emptyTrait(), uid: nextUid() }])}
          >
            {t("addTrait")}
          </Button>
          {!canAddTrait ? (
            <p className="mt-1 font-sans text-xs text-muted-foreground">{t("maxTraits", { max: limits.maxTraits })}</p>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}
