"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import {
  Plus,
  ListOrdered,
} from "lucide-react";
import EtapaModal from "@/components/rrhh/EtapaModal";
import DeleteConfirmModal from "@/components/rrhh/DeleteConfirmModal";
import {
  AdminEmptyState,
  AdminErrorPanel,
  AdminLoadingState,
  AdminPageFrame,
  AdminSummaryBar,
  AdminSurface,
} from "@/components/portal-admin/admin-page-chrome";
import { SortableStagesList } from "@/components/portal-admin/sortable-stages-list";
import PortalPageHeader from "@/components/ui/PortalPageHeader";
import { Button } from "@/components/ui/Button";
import Snackbar from "@/components/ui/Snackbar";
import { apiClient } from "@/lib/api";
import { unwrapListArray } from "@/lib/api/query-paging";
import { getApiErrorMessage } from "@/lib/api-error";
import { buildRecruiterStagePutPayload } from "@/lib/recruiterStagePayload";
import {
  applyEvaluationStageToggleLocal,
  canEnableEvaluationStage,
  isEvaluationPipelineStage,
  readIsEvaluationStageFromApi,
} from "@/lib/recruiter/evaluation-stage";
import {
  applyHiredStageToggleLocal,
  applyInterviewStageToggleLocal,
  canEnableFinalOrHiredStage,
  canEnableInterviewStage,
  isInterviewPipelineStage,
  readIsInterviewStageFromApi,
} from "@/lib/recruiter/interview-stage";

/**
 * Global platform stages catalog URL.
 */
const stagesUrl = (suffix = "") => {
  const base = `/api/recruiter/stages`;
  return suffix ? `${base}/${suffix}` : base;
};

/**
 * Orden de etapa: siempre `orderIndex` (mismo nombre y semántica que el API, 1…n).
 */
const mapStageFromApi = (item, index = 0) => {
  const id = String(item?.id ?? item?.uuid ?? index);
  const name = item.name ?? item.stage_name ?? "";
  const description = item.description ?? "";
  const raw = item.orderIndex ?? item.order ?? item.stage_order;
  const parsed = Number(raw);
  const orderIndex = Number.isFinite(parsed) ? parsed : index + 1;

  return {
    id,
    name,
    description,
    orderIndex,
    isDefault: Boolean(
      item.isDefault ?? item.is_default ?? item.IsDefault
    ),
    final: Boolean(item.final ?? item.Final),
    isHiredStage: Boolean(item.isHiredStage ?? item.is_hired_stage),
    isInterviewStage: readIsInterviewStageFromApi(item),
    isEvaluationStage: readIsEvaluationStageFromApi(item),
    triggersNotification: Boolean(item.triggersNotification),
    notificationTemplateId: item.notificationTemplateId ?? null,
  };
};

/** Mismo criterio que el API con orderIndex repetidos: ordenar por orderIndex y desempatar por id. */
const sortStagesStable = (a, b) => {
  if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
  return String(a.id).localeCompare(String(b.id));
};

const persistStageOrdersSequential = async (orderedStages) => {
  for (let i = 0; i < orderedStages.length; i++) {
    const stage = orderedStages[i];
    await apiClient.put(
      stagesUrl(stage.id),
      buildRecruiterStagePutPayload(stage)
    );
  }
};

const DefaultStageSwitch = ({ stage, onActivate, disabled, isUpdating, tStages }) => {
  const isOn = Boolean(stage.isDefault);
  const handleClick = () => {
    if (disabled || isUpdating) return;
    if (isOn) return;
    onActivate(stage);
  };
  const handleKeyDown = (e) => {
    if (disabled || isUpdating) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (isOn) return;
    onActivate(stage);
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={
          isOn
            ? tStages("switches.defaultActive", { name: stage.name })
            : tStages("switches.markDefault", { name: stage.name })
        }
        disabled={disabled || isUpdating}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-[background-color,box-shadow,border-color,opacity] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-pink/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
          isUpdating ? "opacity-60" : "opacity-100"
        } ${
          isOn
            ? "bg-vo-pink shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]"
            : "border border-slate-300/80 bg-slate-100 shadow-[inset_0_1px_1px_rgba(15,23,42,0.06)]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-background transition-[transform,box-shadow] duration-200 ease-out ${
            isOn
              ? "translate-x-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
              : "translate-x-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.12)] ring-1 ring-slate-300/40"
          }`}
          aria-hidden
        />
      </button>
      {isUpdating && (
        <div className="absolute -right-6 top-1/2 -translate-y-1/2">
          <div
            className="h-3 w-3 animate-spin rounded-full border-2 border-vo-pink border-t-transparent"
            aria-hidden
          />
        </div>
      )}
    </div>
  );
};

const FinalStageSwitch = ({ stage, onToggle, disabled, isUpdating, tStages }) => {
  const isOn = Boolean(stage.final);
  const handleClick = () => {
    if (disabled || isUpdating) return;
    onToggle(stage, !isOn);
  };
  const handleKeyDown = (e) => {
    if (disabled || isUpdating) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onToggle(stage, !isOn);
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={
          isOn
            ? tStages("switches.finalActive", { name: stage.name })
            : tStages("switches.markFinal", { name: stage.name })
        }
        disabled={disabled || isUpdating}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-[background-color,box-shadow,border-color,opacity] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
          isUpdating ? "opacity-60" : "opacity-100"
        } ${
          isOn
            ? "bg-vo-purple shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]"
            : "border border-slate-300/80 bg-slate-100 shadow-[inset_0_1px_1px_rgba(15,23,42,0.06)]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-background transition-[transform,box-shadow] duration-200 ease-out ${
            isOn
              ? "translate-x-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
              : "translate-x-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.12)] ring-1 ring-slate-300/40"
          }`}
          aria-hidden
        />
      </button>
      {isUpdating && (
        <div className="absolute -right-6 top-1/2 -translate-y-1/2">
          <div
            className="h-3 w-3 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
            aria-hidden
          />
        </div>
      )}
    </div>
  );
};

const HiredStageSwitch = ({ stage, onToggle, disabled, isUpdating, tStages }) => {
  const isOn = Boolean(stage.isHiredStage);
  const handleClick = () => {
    if (disabled || isUpdating) return;
    onToggle(stage, !isOn);
  };
  const handleKeyDown = (e) => {
    if (disabled || isUpdating) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onToggle(stage, !isOn);
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={
          isOn
            ? tStages("switches.hiredActive", { name: stage.name })
            : tStages("switches.markHired", { name: stage.name })
        }
        disabled={disabled || isUpdating}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-[background-color,box-shadow,border-color,opacity] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-ats-terracotta/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
          isUpdating ? "opacity-60" : "opacity-100"
        } ${
          isOn
            ? "bg-ats-terracotta shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]"
            : "border border-slate-300/80 bg-slate-100 shadow-[inset_0_1px_1px_rgba(15,23,42,0.06)]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-background transition-[transform,box-shadow] duration-200 ease-out ${
            isOn
              ? "translate-x-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
              : "translate-x-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.12)] ring-1 ring-slate-300/40"
          }`}
          aria-hidden
        />
      </button>
      {isUpdating && (
        <div className="absolute -right-6 top-1/2 -translate-y-1/2">
          <div
            className="h-3 w-3 animate-spin rounded-full border-2 border-ats-terracotta border-t-transparent"
            aria-hidden
          />
        </div>
      )}
    </div>
  );
};

const InterviewStageSwitch = ({ stage, onToggle, disabled, isUpdating, tStages }) => {
  const isOn = Boolean(stage.isInterviewStage);
  const handleClick = () => {
    if (disabled || isUpdating) return;
    onToggle(stage, !isOn);
  };
  const handleKeyDown = (e) => {
    if (disabled || isUpdating) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onToggle(stage, !isOn);
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={
          isOn
            ? tStages("switches.interviewActive", { name: stage.name })
            : tStages("switches.markInterview", { name: stage.name })
        }
        disabled={disabled || isUpdating}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-[background-color,box-shadow,border-color,opacity] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
          isUpdating ? "opacity-60" : "opacity-100"
        } ${
          isOn
            ? "bg-emerald-600 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]"
            : "border border-slate-300/80 bg-slate-100 shadow-[inset_0_1px_1px_rgba(15,23,42,0.06)]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-background transition-[transform,box-shadow] duration-200 ease-out ${
            isOn
              ? "translate-x-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
              : "translate-x-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.12)] ring-1 ring-slate-300/40"
          }`}
          aria-hidden
        />
      </button>
      {isUpdating && (
        <div className="absolute -right-6 top-1/2 -translate-y-1/2">
          <div
            className="h-3 w-3 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent"
            aria-hidden
          />
        </div>
      )}
    </div>
  );
};

const EvaluationStageSwitch = ({ stage, onToggle, disabled, isUpdating, tStages }) => {
  const isOn = Boolean(stage.isEvaluationStage);
  const handleClick = () => {
    if (disabled || isUpdating) return;
    onToggle(stage, !isOn);
  };
  const handleKeyDown = (e) => {
    if (disabled || isUpdating) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onToggle(stage, !isOn);
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={
          isOn
            ? tStages("switches.evaluationActive", { name: stage.name })
            : tStages("switches.markEvaluation", { name: stage.name })
        }
        disabled={disabled || isUpdating}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-[background-color,box-shadow,border-color,opacity] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
          isUpdating ? "opacity-60" : "opacity-100"
        } ${
          isOn
            ? "bg-vo-purple shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]"
            : "border border-slate-300/80 bg-slate-100 shadow-[inset_0_1px_1px_rgba(15,23,42,0.06)]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-background transition-[transform,box-shadow] duration-200 ease-out ${
            isOn
              ? "translate-x-5 shadow-[0_1px_3px_rgba(15,23,42,0.18)]"
              : "translate-x-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.12)] ring-1 ring-slate-300/40"
          }`}
          aria-hidden
        />
      </button>
      {isUpdating && (
        <div className="absolute -right-6 top-1/2 -translate-y-1/2">
          <div
            className="h-3 w-3 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
            aria-hidden
          />
        </div>
      )}
    </div>
  );
};

export default function EtapasPage() {
  const tStages = useTranslations("AdminPortal.stages");
  const tCommon = useTranslations("Common");
  const stagesFetchGenerationRef = useRef(0);
  const [stages, setStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStage, setEditingStage] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [stageToDelete, setStageToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [reorderLoading, setReorderLoading] = useState(false);
  const [defaultStageSwitchLoading, setDefaultStageSwitchLoading] = useState(false);
  const [finalStageSwitchLoading, setFinalStageSwitchLoading] = useState(false);
  const [hiredStageSwitchLoading, setHiredStageSwitchLoading] = useState(false);
  const [interviewStageSwitchLoading, setInterviewStageSwitchLoading] = useState(false);
  const [evaluationStageSwitchLoading, setEvaluationStageSwitchLoading] = useState(false);
  const [updatingDefaultStageId, setUpdatingDefaultStageId] = useState(null);
  const [updatingFinalStageId, setUpdatingFinalStageId] = useState(null);
  const [updatingHiredStageId, setUpdatingHiredStageId] = useState(null);
  const [updatingInterviewStageId, setUpdatingInterviewStageId] = useState(null);
  const [updatingEvaluationStageId, setUpdatingEvaluationStageId] = useState(null);
  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success",
    message: "",
  });

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const stagesLoadFailedMessage = tStages("errors.loadFailed");

  const fetchStages = useCallback(async () => {
    const generation = ++stagesFetchGenerationRef.current;
    setLoading(true);
    setFetchError(null);
    try {
      const data = await apiClient.get(stagesUrl());
      if (generation !== stagesFetchGenerationRef.current) return;
      const list = unwrapListArray(data);
      const mapped = list.map((item, i) => mapStageFromApi(item, i));
      setStages([...mapped].sort(sortStagesStable));
    } catch (err) {
      if (generation !== stagesFetchGenerationRef.current) return;
      setFetchError(
        getApiErrorMessage(err) || stagesLoadFailedMessage
      );
      setStages([]);
    } finally {
      if (generation === stagesFetchGenerationRef.current) {
        setLoading(false);
      }
    }
  }, [stagesLoadFailedMessage]);

  useEffect(() => {
    void fetchStages();
  }, [fetchStages]);

  const handleModalSubmit = async (wasCreating, createdStage) => {
    await fetchStages();
    
    // Si se creó una etapa, dejarla primera (orderIndex 1) y reenumerar el resto
    if (wasCreating && createdStage) {
      try {
        const data = await apiClient.get(stagesUrl());
        const list = unwrapListArray(data);
        const mappedStages = list.map((item, i) => mapStageFromApi(item, i));
        
        const createdId = String(createdStage?.id ?? createdStage?.uuid ?? "");
        const newStage = mappedStages.find((s) => String(s.id) === createdId);
        const others = mappedStages
          .filter((s) => String(s.id) !== createdId)
          .sort(sortStagesStable);

        const sortedStages = newStage
          ? [newStage, ...others]
          : [...mappedStages].sort(sortStagesStable);
        const reorderedStages = sortedStages.map((stage, index) => ({
          ...stage,
          orderIndex: index + 1,
        }));
        
        await persistStageOrdersSequential(reorderedStages);

        await fetchStages();
      } catch (err) {
        console.error("Error reordering stages:", err);
      }
    }

    setEditingStage(null);
    setSnackbar({
      open: true,
      variant: "success",
      message: wasCreating
        ? tStages("toasts.created")
        : tStages("toasts.updated"),
    });
  };

  const handleDefaultStageActivate = async (targetStage) => {
    if (defaultStageSwitchLoading) return;
    if (targetStage.isDefault) return;
    const stageId = String(targetStage.id);
    
    // Actualización optimista: actualizar el estado local inmediatamente
    setStages((prevStages) =>
      prevStages.map((s) =>
        String(s.id) === stageId
          ? { ...s, isDefault: true }
          : { ...s, isDefault: false }
      )
    );
    
    setUpdatingDefaultStageId(stageId);
    setDefaultStageSwitchLoading(true);

    try {
      const target =
        stages.find((s) => String(s.id) === stageId) ?? targetStage;
      
      await apiClient.put(
        stagesUrl(stageId),
        buildRecruiterStagePutPayload({ ...target, isDefault: true })
      );
      
      // Desactivar las demás etapas
      for (const s of stages) {
        if (String(s.id) === stageId) continue;
        await apiClient.put(
          stagesUrl(s.id),
          buildRecruiterStagePutPayload({ ...s, isDefault: false })
        );
      }

      // Pequeño delay para una transición más suave
      await new Promise((resolve) => setTimeout(resolve, 300));

      setSnackbar({
        open: true,
        variant: "success",
        message: tStages("toasts.defaultUpdated"),
      });
    } catch (err) {
      // Revertir el cambio optimista en caso de error
      // Intentar restaurar el estado anterior o refrescar desde el servidor
      await fetchStages();
      
      setSnackbar({
        open: true,
        variant: "error",
        message:
          getApiErrorMessage(err) || tStages("errors.defaultUpdateFailed"),
      });
    } finally {
      setUpdatingDefaultStageId(null);
      setDefaultStageSwitchLoading(false);
    }
  };

  const handleFinalStageToggle = async (targetStage, newValue) => {
    if (finalStageSwitchLoading) return;
    if (newValue && !canEnableFinalOrHiredStage(targetStage)) {
      const message = isEvaluationPipelineStage(targetStage)
        ? tStages("errors.finalCannotCombineEvaluation")
        : tStages("errors.finalCannotCombineInterview");
      setSnackbar({
        open: true,
        variant: "error",
        message,
      });
      return;
    }
    const stageId = String(targetStage.id);
    
    // Actualización optimista: actualizar el estado local inmediatamente
    setStages((prevStages) =>
      prevStages.map((s) =>
        String(s.id) === stageId ? { ...s, final: newValue } : s
      )
    );
    
    setUpdatingFinalStageId(stageId);
    setFinalStageSwitchLoading(true);

    try {
      const target =
        stages.find((s) => String(s.id) === stageId) ?? targetStage;
      
      await apiClient.put(
        stagesUrl(stageId),
        buildRecruiterStagePutPayload({ ...target, final: newValue })
      );

      // Pequeño delay para una transición más suave
      await new Promise((resolve) => setTimeout(resolve, 300));

      setSnackbar({
        open: true,
        variant: "success",
        message: newValue
          ? tStages("toasts.finalMarked")
          : tStages("toasts.finalUnmarked"),
      });
    } catch (err) {
      // Revertir el cambio optimista en caso de error
      setStages((prevStages) =>
        prevStages.map((s) =>
          String(s.id) === stageId ? { ...s, final: !newValue } : s
        )
      );
      
      setSnackbar({
        open: true,
        variant: "error",
        message:
          getApiErrorMessage(err) || tStages("errors.updateFailed"),
      });
    } finally {
      setUpdatingFinalStageId(null);
      setFinalStageSwitchLoading(false);
    }
  };

  const handleHiredStageToggle = async (targetStage, newValue) => {
    if (hiredStageSwitchLoading) return;
    if (newValue && !canEnableFinalOrHiredStage(targetStage)) {
      const message = isEvaluationPipelineStage(targetStage)
        ? tStages("errors.hiredCannotCombineEvaluation")
        : tStages("errors.hiredCannotCombineInterview");
      setSnackbar({
        open: true,
        variant: "error",
        message,
      });
      return;
    }
    const stageId = String(targetStage.id);
    const previouslyHiredIds = newValue
      ? stages
          .filter(
            (s) =>
              Boolean(s.isHiredStage) && String(s.id) !== stageId
          )
          .map((s) => String(s.id))
      : [];

    setStages((prevStages) =>
      applyHiredStageToggleLocal(prevStages, stageId, newValue)
    );

    setUpdatingHiredStageId(stageId);
    setHiredStageSwitchLoading(true);

    try {
      if (newValue) {
        for (const previousId of previouslyHiredIds) {
          await apiClient.patch(`${stagesUrl(previousId)}/hired-stage`, {
            isHiredStage: false,
          });
        }
      }

      const updatedStage = await apiClient.patch(
        `${stagesUrl(stageId)}/hired-stage`,
        { isHiredStage: newValue }
      );

      setStages((prevStages) =>
        applyHiredStageToggleLocal(
          prevStages.map((s) =>
            String(s.id) === stageId ? mapStageFromApi(updatedStage) : s
          ),
          stageId,
          newValue
        )
      );

      await new Promise((resolve) => setTimeout(resolve, 300));

      setSnackbar({
        open: true,
        variant: "success",
        message: newValue
          ? tStages("toasts.hiredMarked")
          : tStages("toasts.hiredUnmarked"),
      });
    } catch (err) {
      await fetchStages();

      let errorMessage = tStages("errors.hiredUpdateFailed");

      if (err?.status === 403 || err?.response?.status === 403) {
        errorMessage = tStages("errors.forbidden");
      } else if (err?.status === 404 || err?.response?.status === 404) {
        errorMessage = tStages("errors.notFound");
      } else if (getApiErrorMessage(err)) {
        errorMessage = getApiErrorMessage(err);
      }

      setSnackbar({
        open: true,
        variant: "error",
        message: errorMessage,
      });
    } finally {
      setUpdatingHiredStageId(null);
      setHiredStageSwitchLoading(false);
    }
  };

  const handleInterviewStageToggle = async (targetStage, newValue) => {
    if (interviewStageSwitchLoading) return;
    if (newValue && !canEnableInterviewStage(targetStage)) {
      let message = tStages("errors.interviewCannotCombineFinal");
      if (isEvaluationPipelineStage(targetStage)) {
        message = tStages("errors.interviewCannotCombineEvaluation");
      } else if (targetStage.isHiredStage) {
        message = tStages("errors.interviewCannotCombineHired");
      }
      setSnackbar({
        open: true,
        variant: "error",
        message,
      });
      return;
    }

    const stageId = String(targetStage.id);
    const previousInterviewId = stages.find((s) =>
      isInterviewPipelineStage(s)
    )?.id;

    setStages((prevStages) =>
      applyInterviewStageToggleLocal(prevStages, stageId, newValue)
    );

    setUpdatingInterviewStageId(stageId);
    setInterviewStageSwitchLoading(true);

    try {
      const updatedStage = await apiClient.patch(
        `${stagesUrl(stageId)}/interview-stage`,
        { isInterviewStage: newValue }
      );

      setStages((prevStages) =>
        applyInterviewStageToggleLocal(
          prevStages.map((s) =>
            String(s.id) === stageId ? mapStageFromApi(updatedStage) : s
          ),
          stageId,
          newValue
        )
      );

      await new Promise((resolve) => setTimeout(resolve, 300));

      setSnackbar({
        open: true,
        variant: "success",
        message: newValue
          ? tStages("toasts.interviewMarked")
          : tStages("toasts.interviewUnmarked"),
      });
    } catch (err) {
      setStages((prevStages) =>
        prevStages.map((s) => {
          if (String(s.id) === stageId) {
            return { ...s, isInterviewStage: !newValue };
          }
          if (
            newValue &&
            previousInterviewId &&
            String(s.id) === String(previousInterviewId)
          ) {
            return { ...s, isInterviewStage: true };
          }
          return s;
        })
      );

      let errorMessage = tStages("errors.interviewUpdateFailed");
      if (err?.status === 403 || err?.response?.status === 403) {
        errorMessage = tStages("errors.forbidden");
      } else if (err?.status === 404 || err?.response?.status === 404) {
        errorMessage = tStages("errors.notFound");
        setTimeout(() => fetchStages(), 1000);
      } else if (getApiErrorMessage(err)) {
        errorMessage = getApiErrorMessage(err);
      }

      setSnackbar({
        open: true,
        variant: "error",
        message: errorMessage,
      });
    } finally {
      setUpdatingInterviewStageId(null);
      setInterviewStageSwitchLoading(false);
    }
  };

  const handleEvaluationStageToggle = async (targetStage, newValue) => {
    if (evaluationStageSwitchLoading) return;
    if (newValue && !canEnableEvaluationStage(targetStage)) {
      let message = tStages("errors.evaluationCannotCombineFinal");
      if (isInterviewPipelineStage(targetStage)) {
        message = tStages("errors.evaluationCannotCombineInterview");
      } else if (targetStage.isHiredStage) {
        message = tStages("errors.evaluationCannotCombineHired");
      }
      setSnackbar({
        open: true,
        variant: "error",
        message,
      });
      return;
    }

    const stageId = String(targetStage.id);
    const previousEvaluationId = stages.find((s) =>
      isEvaluationPipelineStage(s)
    )?.id;

    setStages((prevStages) =>
      applyEvaluationStageToggleLocal(prevStages, stageId, newValue)
    );

    setUpdatingEvaluationStageId(stageId);
    setEvaluationStageSwitchLoading(true);

    try {
      const updatedStage = await apiClient.patch(
        `${stagesUrl(stageId)}/evaluation-stage`,
        { isEvaluationStage: newValue }
      );

      setStages((prevStages) =>
        applyEvaluationStageToggleLocal(
          prevStages.map((s) =>
            String(s.id) === stageId ? mapStageFromApi(updatedStage) : s
          ),
          stageId,
          newValue
        )
      );

      await new Promise((resolve) => setTimeout(resolve, 300));

      setSnackbar({
        open: true,
        variant: "success",
        message: newValue
          ? tStages("toasts.evaluationMarked")
          : tStages("toasts.evaluationUnmarked"),
      });
    } catch (err) {
      setStages((prevStages) =>
        prevStages.map((s) => {
          if (String(s.id) === stageId) {
            return { ...s, isEvaluationStage: !newValue };
          }
          if (
            newValue &&
            previousEvaluationId &&
            String(s.id) === String(previousEvaluationId)
          ) {
            return { ...s, isEvaluationStage: true };
          }
          return s;
        })
      );

      let errorMessage = tStages("errors.evaluationUpdateFailed");
      if (err?.status === 403 || err?.response?.status === 403) {
        errorMessage = tStages("errors.forbidden");
      } else if (err?.status === 404 || err?.response?.status === 404) {
        errorMessage = tStages("errors.notFound");
        setTimeout(() => fetchStages(), 1000);
      } else if (getApiErrorMessage(err)) {
        errorMessage = getApiErrorMessage(err);
      }

      setSnackbar({
        open: true,
        variant: "error",
        message: errorMessage,
      });
    } finally {
      setUpdatingEvaluationStageId(null);
      setEvaluationStageSwitchLoading(false);
    }
  };

  const handleEdit = (stage) => {
    setEditingStage(stage);
    setIsModalOpen(true);
  };

  const handleDelete = (stage) => {
    setStageToDelete(stage);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!stageToDelete) return;
    setDeleteLoading(true);
    try {
      await apiClient.delete(
        stagesUrl(stageToDelete.id)
      );
      setIsDeleteModalOpen(false);
      setStageToDelete(null);
      
      // After deleting, reorder all remaining stages
      try {
        const data = await apiClient.get(stagesUrl());
        const list = unwrapListArray(data);
        const mappedStages = list.map((item, i) => mapStageFromApi(item, i));
        
        // Sort by current order and reassign sequential order
        const sortedStages = [...mappedStages].sort(sortStagesStable);
        const reorderedStages = sortedStages.map((stage, index) => ({
          ...stage,
          orderIndex: index + 1,
        }));

        await persistStageOrdersSequential(reorderedStages);

        // Refresh the list
        await fetchStages();
      } catch (err) {
        console.error("Error reordering stages after delete:", err);
        // Still refresh even if reorder fails
        await fetchStages();
      }

      setSnackbar({
        open: true,
        variant: "success",
        message: tStages("toasts.deleted"),
      });
    } catch (err) {
      setSnackbar({
        open: true,
        variant: "error",
        message:
          getApiErrorMessage(err) || tStages("errors.deleteFailed"),
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleCloseDeleteModal = () => {
    if (!deleteLoading) {
      setIsDeleteModalOpen(false);
      setStageToDelete(null);
    }
  };

  const handleNewStage = () => {
    setEditingStage(null);
    setIsModalOpen(true);
  };

  const handleReorder = async (items) => {
    if (reorderLoading) return;

    if (items.length !== stages.length) {
      setSnackbar({
        open: true,
        variant: "warning",
        message: tStages("errors.reorderFailed"),
      });
      await fetchStages();
      return;
    }

    const updatedStages = items.map((item, index) => ({
      ...item,
      orderIndex: index + 1,
    }));

    setStages(updatedStages);
    setReorderLoading(true);

    try {
      await persistStageOrdersSequential(updatedStages);
      setSnackbar({
        open: true,
        variant: "success",
        message: tStages("toasts.orderSaved"),
      });
    } catch (err) {
      setSnackbar({
        open: true,
        variant: "error",
        message:
          getApiErrorMessage(err) || tStages("errors.reorderFailed"),
      });
      await fetchStages();
    } finally {
      setReorderLoading(false);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingStage(null);
  };

  const sortedStages = [...stages].sort(sortStagesStable);

  const sortableItems = sortedStages.map((stage) => ({
    ...stage,
    onEdit: handleEdit,
    onDelete: handleDelete,
    onDefaultActivate: handleDefaultStageActivate,
    onFinalToggle: handleFinalStageToggle,
    onHiredToggle: handleHiredStageToggle,
    onInterviewToggle: handleInterviewStageToggle,
    onEvaluationToggle: handleEvaluationStageToggle,
    defaultSwitchDisabled: reorderLoading || deleteLoading,
    defaultSwitchUpdating: updatingDefaultStageId === String(stage.id),
    finalSwitchDisabled:
      reorderLoading ||
      deleteLoading ||
      isInterviewPipelineStage(stage) ||
      isEvaluationPipelineStage(stage),
    finalSwitchUpdating: updatingFinalStageId === String(stage.id),
    hiredSwitchDisabled:
      reorderLoading ||
      deleteLoading ||
      isInterviewPipelineStage(stage) ||
      isEvaluationPipelineStage(stage),
    hiredSwitchUpdating: updatingHiredStageId === String(stage.id),
    interviewSwitchDisabled:
      reorderLoading ||
      deleteLoading ||
      (!isInterviewPipelineStage(stage) && !canEnableInterviewStage(stage)),
    interviewSwitchUpdating: updatingInterviewStageId === String(stage.id),
    evaluationSwitchDisabled:
      reorderLoading ||
      deleteLoading ||
      (!isEvaluationPipelineStage(stage) && !canEnableEvaluationStage(stage)),
    evaluationSwitchUpdating: updatingEvaluationStageId === String(stage.id),
  }));

  return (
    <>
      <AdminPageFrame>
              <PortalPageHeader
                  title={tStages("page.title")}
                  description={tStages("page.description")}
                  layout="split"
                  actions={
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={handleNewStage}
                        disabled={false}
                        aria-label={tStages("actions.newStageAria")}
                      >
                        <Plus className="h-4 w-4" aria-hidden />
                        {tStages("actions.newStage")}
                      </Button>
                    </>
                  }
                />
                {reorderLoading ? (
                  <AdminSummaryBar ariaLabel={tStages("loadingStates.savingOrder")}>
                    <div className="flex items-center gap-2 text-vo-purple">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-vo-purple border-t-transparent" aria-hidden />
                      <span className="font-sans text-sm font-medium">
                        {tStages("loadingStates.savingOrder")}
                      </span>
                    </div>
                  </AdminSummaryBar>
                ) : null}
                {loading ? (
                    <AdminSurface>
                      <AdminLoadingState label={tStages("loadingStates.loading")} />
                    </AdminSurface>
                  ) : fetchError ? (
                    <AdminErrorPanel
                      message={fetchError}
                      onRetry={fetchStages}
                      retryLabel={tStages("actions.retry")}
                    />
                  ) : sortedStages.length === 0 ? (
                    <AdminSurface>
                      <AdminEmptyState
                        icon={ListOrdered}
                        title={tStages("emptyStates.notFound")}
                        action={
                          <Button type="button" variant="primary" onClick={handleNewStage}>
                            <Plus className="h-4 w-4" aria-hidden />
                            {tStages("actions.createStage")}
                          </Button>
                        }
                      />
                    </AdminSurface>
                  ) : (
                    <div
                      className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-sm"
                      role="region"
                      aria-label={tStages("page.listAria")}
                    >
                    <SortableStagesList
                      items={sortableItems}
                      disabled={reorderLoading || deleteLoading}
                      onReorder={handleReorder}
                      tStages={tStages}
                      renderSwitches={{
                        Default: DefaultStageSwitch,
                        Final: FinalStageSwitch,
                        Hired: HiredStageSwitch,
                        Interview: InterviewStageSwitch,
                        Evaluation: EvaluationStageSwitch,
                      }}
                    />
                    </div>
                  )}
      </AdminPageFrame>

      <EtapaModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSubmit={handleModalSubmit}
        editingStage={editingStage}
        setAsDefaultOnCreate={!editingStage && stages.length === 0}
        onSnackbar={(message, variant = "success") =>
          setSnackbar({ open: true, message, variant })
        }
      />

      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={handleCloseDeleteModal}
        onConfirm={handleConfirmDelete}
        title={tStages("deleteConfirm.title")}
        message={
          stageToDelete
            ? tStages("deleteConfirm.message", { name: stageToDelete.name })
            : ""
        }
        confirmText={tStages("actions.accept")}
        cancelText={tCommon("cancel")}
        loading={deleteLoading}
      />

      <Snackbar
        open={snackbar.open}
        onClose={handleCloseSnackbar}
        variant={snackbar.variant}
        message={snackbar.message}
      />
    </>
  );
}
