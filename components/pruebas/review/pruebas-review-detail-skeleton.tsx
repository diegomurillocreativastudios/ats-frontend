import PageLoader from "@/components/ui/PageLoader"

const BAR = "skeleton-shimmer rounded-md"
const CARD =
  "glass-card flex flex-col gap-4 rounded-xl border border-border p-4 md:p-5"

function Bar({ className }: { className: string }) {
  return <div className={`${BAR} ${className}`} />
}

function QuestionCardSkeleton() {
  return (
    <li className={CARD}>
      {/* Pregunta abierta N + prompt */}
      <div className="flex flex-col gap-2">
        <Bar className="h-3 w-28" />
        <Bar className="h-6 w-3/4" />
      </div>
      {/* Respuesta del candidato */}
      <div className="flex flex-col gap-2">
        <Bar className="h-3 w-36" />
        <Bar className="h-4 w-full" />
        <Bar className="h-4 w-11/12" />
        <Bar className="h-4 w-2/3" />
      </div>
      {/* Rúbrica + máximo */}
      <div className="flex flex-col gap-2">
        <Bar className="h-3 w-20" />
        <Bar className="h-4 w-5/6" />
        <Bar className="h-3 w-32" />
      </div>
      {/* Puntos otorgados */}
      <div className="flex flex-col gap-1.5">
        <Bar className="h-4 w-32" />
        <Bar className="h-11 w-full" />
        <Bar className="h-3 w-40" />
      </div>
      {/* Observaciones */}
      <div className="flex flex-col gap-1.5">
        <Bar className="h-4 w-36" />
        <Bar className="h-24 w-full" />
      </div>
    </li>
  )
}

/**
 * Placeholder that mirrors the real review detail layout, shown behind the
 * centered loader while the review loads.
 */
export function PruebasReviewDetailSkeleton() {
  return (
    <>
      <div
        className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8"
        aria-hidden="true"
      >
        {/* Volver + encabezado */}
        <div className="flex flex-col gap-3">
          <Bar className="h-11 w-44" />
          <Bar className="h-8 w-2/3 max-w-md" />
          <Bar className="h-4 w-1/2 max-w-sm" />
        </div>

        {/* Progreso y último guardado */}
        <div className="flex flex-wrap items-center gap-3">
          <Bar className="h-4 w-36" />
          <Bar className="h-4 w-56" />
        </div>

        {/* Instrucciones de la evaluación */}
        <section className="glass-card rounded-xl border border-border p-4 md:p-5">
          <Bar className="h-5 w-56" />
          <div className="mt-3 flex flex-col gap-2">
            <Bar className="h-4 w-full" />
            <Bar className="h-4 w-5/6" />
          </div>
        </section>

        {/* Preguntas */}
        <ol className="flex flex-col gap-4">
          <QuestionCardSkeleton />
          <QuestionCardSkeleton />
        </ol>

        {/* Guardar / Finalizar */}
        <div className="flex gap-3">
          <Bar className="h-11 w-28" />
          <Bar className="h-11 w-44" />
        </div>
      </div>
      <PageLoader />
    </>
  )
}
