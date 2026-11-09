import { AlertTriangle, CheckCircle2, ThumbsUp, XCircle } from 'lucide-react'
import type { CheckMeaning } from '../../lib/pregnancyCheck'

const TONE = {
  good: { box: 'border-emerald-200 bg-emerald-50 text-emerald-800', title: 'text-emerald-900' },
  bad: { box: 'border-red-200 bg-red-50 text-red-800', title: 'text-red-900' },
  warn: { box: 'border-amber-200 bg-amber-50 text-amber-800', title: 'text-amber-900' },
}

/** "What this means" — her heat checks in plain words (the form's preview,
 *  and the card's result so far). The app only suggests; the Owner decides. */
export function HeatMeaningBox({
  meaning,
  title,
  text,
  testId,
}: {
  meaning: CheckMeaning
  title: string
  text: string
  testId?: string
}) {
  const tone = TONE[meaning.tone]
  const Icon =
    meaning.tone === 'bad'
      ? XCircle
      : meaning.tone === 'warn'
        ? AlertTriangle
        : meaning.key === 'heatMeaningNoReturn' || meaning.key === 'heatMeaningScanPregnant'
          ? CheckCircle2
          : ThumbsUp
  return (
    <div data-testid={testId} data-tone={meaning.tone} className={`rounded-xl border px-3 py-2.5 text-sm ${tone.box}`}>
      <p className={`mb-0.5 text-xs font-semibold uppercase tracking-wide ${tone.title}`}>{title}</p>
      <p className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 flex-shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </p>
    </div>
  )
}
