import { CalendarDays } from 'lucide-react'

// Shared look of the Edit Breeding and Rebreed windows (same on the phone).

/** `**bold**` parts of a sentence drawn bold. */
function Bold({ text, className }: { text: string; className?: string }) {
  return (
    <>
      {text.split('**').map((part, i) =>
        i % 2 ? (
          <b key={i} className={`font-semibold ${className ?? ''}`}>
            {part}
          </b>
        ) : (
          part
        ),
      )}
    </>
  )
}

/** The one blue line at the top. */
export function BreedingInfoLine({ text, testId }: { text: string; testId?: string }) {
  return (
    <div
      data-testid={testId}
      className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-[13.5px] leading-snug text-blue-700"
    >
      <CalendarDays aria-hidden="true" className="mt-px size-4 flex-shrink-0" />
      <span>
        <Bold text={text} />
      </span>
    </div>
  )
}

/** The small note under "Bred on": green ✓, amber, red or a quiet grey line. */
export function BreedingDateNote({
  text,
  tone,
  testId,
}: {
  text: string
  tone: 'ok' | 'warn' | 'error' | 'muted'
  testId?: string
}) {
  if (tone === 'ok' || tone === 'muted')
    return (
      <p
        data-testid={testId}
        data-tone={tone}
        className={`mt-1.5 text-[12.5px] ${tone === 'ok' ? 'text-emerald-700' : 'text-neutral-500'}`}
      >
        <Bold text={text} className="text-neutral-900" />
      </p>
    )
  return (
    <p
      data-testid={testId}
      data-tone={tone}
      role={tone === 'error' ? 'alert' : undefined}
      className={`mt-1.5 rounded-lg border px-2.5 py-2 text-[12.5px] leading-snug ${
        tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-red-200 bg-red-50 text-red-700'
      }`}
    >
      {text}
    </p>
  )
}

const HEAT_BOX = {
  window: { box: 'border-emerald-200 bg-emerald-50 text-emerald-800', dot: 'bg-emerald-600 ring-4 ring-emerald-100' },
  before: { box: 'border-blue-200 bg-blue-50 text-blue-800', dot: 'bg-blue-700' },
  beyond: { box: 'border-amber-200 bg-amber-50 text-amber-800', dot: 'bg-amber-700' },
}

/** Her heat days on a Needs rebreeding card: green = now, blue = coming,
 *  amber = passed. */
export function RebreedHeatBox({
  phase,
  title,
  body,
}: {
  phase: keyof typeof HEAT_BOX
  title: string
  body: string
}) {
  const tone = HEAT_BOX[phase]
  return (
    <div data-testid="card-heat-box" data-phase={phase} className={`mt-3 rounded-xl border px-3 py-2.5 ${tone.box}`}>
      <p className="flex items-center gap-2 text-[13.5px] font-semibold">
        <span aria-hidden="true" className={`size-2 flex-shrink-0 rounded-full ${tone.dot}`} />
        {title}
      </p>
      <p className="mt-1 text-[12.5px] leading-snug">
        <Bold text={body} />
      </p>
    </div>
  )
}

/** Cancel (outline) and the green save button, side by side. */
export function BreedingButtons({
  cancelLabel,
  saveLabel,
  onCancel,
  onSave,
  disabled,
  saving,
  submit,
}: {
  cancelLabel: string
  saveLabel: string
  onCancel: () => void
  onSave?: () => void
  disabled?: boolean
  saving?: boolean
  /** The save button submits its form. */
  submit?: boolean
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 pt-1">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-800 transition-colors hover:bg-neutral-50"
      >
        {cancelLabel}
      </button>
      <button
        type={submit ? 'submit' : 'button'}
        onClick={onSave}
        disabled={disabled || saving}
        aria-busy={saving || undefined}
        className="rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-300"
      >
        {saveLabel}
      </button>
    </div>
  )
}
