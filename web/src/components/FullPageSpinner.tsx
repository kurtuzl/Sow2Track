export function FullPageSpinner({ label }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-neutral-50">
      <span
        aria-hidden="true"
        className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent"
      />
      {label && <p className="text-sm text-neutral-500">{label}</p>}
      <span className="sr-only">Loading</span>
    </div>
  )
}
