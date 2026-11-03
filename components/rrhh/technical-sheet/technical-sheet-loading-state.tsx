interface TechnicalSheetLoadingStateProps {
  label: string
}

export function TechnicalSheetLoadingState({
  label,
}: TechnicalSheetLoadingStateProps) {
  return (
    <div
      className="relative mx-auto flex min-h-0 w-full max-w-[816px] flex-1 flex-col overflow-hidden rounded-lg border border-border bg-white shadow-sm"
      role="status"
    >
      <div
        className="flex min-h-full flex-1 flex-col gap-4 px-8 pt-10 pb-12"
        aria-hidden
      >
        <div className="flex items-start justify-between gap-6">
          <div className="flex flex-1 flex-col gap-3">
            <div className="ts-sheet-shimmer h-3 w-28 rounded-full bg-muted" />
            <div className="ts-sheet-shimmer h-7 w-2/3 max-w-sm rounded-md bg-muted" />
            <div className="ts-sheet-shimmer h-2.5 w-40 rounded-full bg-muted" />
          </div>
          <div className="ts-sheet-shimmer h-12 w-28 shrink-0 rounded-md bg-muted" />
        </div>
        <div className="mt-6 flex flex-col gap-3">
          <div className="ts-sheet-shimmer h-2.5 w-36 rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-full rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[92%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[78%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer mt-5 h-2.5 w-44 rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-full rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[88%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[64%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer mt-5 h-2.5 w-40 rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-full rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[70%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[82%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer mt-5 h-2.5 w-full rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[76%] rounded-full bg-muted" />
          <div className="ts-sheet-shimmer h-2.5 w-[58%] rounded-full bg-muted" />
        </div>
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white/60 backdrop-blur-[2px]">
        <div className="ts-sheet-ring" aria-hidden>
          <span className="ts-sheet-ring__inner" />
        </div>
        <p className="px-6 text-center font-sans text-sm font-medium text-muted-foreground">
          {label}
        </p>
      </div>
    </div>
  )
}
