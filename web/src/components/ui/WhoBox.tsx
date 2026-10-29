import type { ReactNode } from 'react'
import { User, UserPlus } from 'lucide-react'

interface WhoBoxButton {
  label: string
  onClick: () => void
  testId: string
  /** 'give': green — something to do (Give to caretaker / Plan check);
   *  'change': calm grey — it's already set, this only edits it;
   *  'outline': green outline — something to do, but not the card's main action. */
  kind: 'give' | 'change' | 'outline'
  disabled?: boolean
}

interface WhoBoxProps {
  testId: string
  /** "Who will check her for heat?", "Next check", "Farrows her". */
  title: ReactNode
  /** "You · by Nov 1", "Oct 19 · Kurtaker", "Not planned yet". */
  value: ReactNode
  valueTestId: string
  /** Given to a caretaker: a soft green box, a person icon, the name in green. */
  given: boolean
  /** Late: the value in red. */
  late?: boolean
  /** Nothing set yet ("Not planned yet"): the value in grey. */
  muted?: boolean
  /** One small line under it ("It's on Kurtaker's task list"). */
  note?: ReactNode
  noteTestId?: string
  button?: WhoBoxButton | null
  /** One line, no box: "Farrows her: You" and the button as a small link. */
  compact?: boolean
}

/** Who does it — the same box everywhere (heat check, next health check,
 *  farrowing): white when it's yours, soft green with a person icon when
 *  it's given to a caretaker. Green button = something to do; grey "Change"
 *  = already set. */
export function WhoBox({ testId, title, value, valueTestId, given, late, muted, note, noteTestId, button, compact }: WhoBoxProps) {
  if (compact)
    return (
      <div
        data-testid={testId}
        data-given={given ? 'caretaker' : 'me'}
        className="flex items-center justify-between gap-2 px-1 py-2 text-xs text-neutral-600"
      >
        <span className="min-w-0">
          {title}:{' '}
          <span
            data-testid={valueTestId}
            data-late={late ? 'yes' : undefined}
            className={`${muted ? 'font-normal text-neutral-500' : late ? 'font-semibold text-red-700' : given ? 'font-semibold text-emerald-700' : 'font-semibold text-neutral-900'}`}
          >
            {value}
          </span>
        </span>
        {button && (
          <button
            type="button"
            data-testid={button.testId}
            onClick={button.onClick}
            disabled={button.disabled}
            className={`flex-shrink-0 text-xs font-semibold hover:underline disabled:opacity-60 ${button.kind === 'change' ? 'text-neutral-500' : 'text-emerald-700'}`}
          >
            {button.label}
          </button>
        )}
      </div>
    )
  return (
    <div
      data-testid={testId}
      data-given={given ? 'caretaker' : 'me'}
      className={`rounded-xl border px-3 py-2 ${given ? 'border-emerald-300 bg-emerald-50' : 'border-neutral-200 bg-white'}`}
    >
      <p className={`text-xs font-semibold ${given ? 'text-emerald-800' : 'text-neutral-600'}`}>{title}</p>
      <div className="mt-1 flex items-center gap-2">
        {given && <User aria-hidden="true" className="size-4 flex-shrink-0 text-emerald-700" />}
        <p
          data-testid={valueTestId}
          data-late={late ? 'yes' : undefined}
          className={`min-w-0 flex-1 text-sm ${
            muted
              ? 'font-normal text-neutral-500'
              : late
                ? 'font-semibold text-red-700'
                : given
                  ? 'font-semibold text-emerald-800'
                  : 'font-semibold text-neutral-900'
          }`}
        >
          {value}
        </p>
        {button &&
          (button.kind === 'outline' ? (
            <button
              type="button"
              data-testid={button.testId}
              onClick={button.onClick}
              disabled={button.disabled}
              className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border-[1.5px] border-emerald-600 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-60"
            >
              <UserPlus aria-hidden="true" className="size-3.5" />
              {button.label}
            </button>
          ) : button.kind === 'give' ? (
            <button
              type="button"
              data-testid={button.testId}
              onClick={button.onClick}
              disabled={button.disabled}
              className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              <UserPlus aria-hidden="true" className="size-3.5" />
              {button.label}
            </button>
          ) : (
            <button
              type="button"
              data-testid={button.testId}
              onClick={button.onClick}
              disabled={button.disabled}
              className="flex-shrink-0 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-60"
            >
              {button.label}
            </button>
          ))}
      </div>
      {note && (
        <p data-testid={noteTestId} className={`mt-0.5 text-[11px] ${given ? 'text-emerald-700' : 'text-neutral-500'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

/** Who has a job, for a page that draws it its own way (the Sow page's Now
 *  card): the name, whether it was given to a caretaker, and the button. */
export interface WhoView {
  name: string
  given: boolean
  action: { label: string; onClick: () => void; testId?: string } | null
}
