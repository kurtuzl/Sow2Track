import { Fragment } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import type { RiskLevel } from '../../lib/types'
import { RISK_STYLES } from './riskStyles'

/** "Health issues" — one tap shows only the sows with a problem (Attention or
 *  Monitoring); tap again for everyone. Same height as the search box. */
export function HealthIssuesChip({ on, count, onChange }: { on: boolean; count: number; onChange: (on: boolean) => void }) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      data-testid="health-issues-chip"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`inline-flex flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
        on ? 'border-red-200 bg-red-50 text-red-700' : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
      }`}
    >
      <AlertTriangle className={`size-4 ${on ? 'text-red-600' : 'text-red-500'}`} aria-hidden="true" />
      {t('healthIssuesChip')}
      <span
        className={`rounded-full px-1.5 text-xs font-bold ${on ? 'bg-red-100 text-red-700' : 'bg-neutral-100 text-neutral-600'}`}
      >
        {count}
      </span>
    </button>
  )
}

/** The typed word marked yellow inside a text (every place it appears). */
export function Highlight({ text, q }: { text: string; q: string }) {
  const word = q.trim().toLowerCase()
  if (!word) return <>{text}</>
  const parts: { s: string; hit: boolean }[] = []
  const low = text.toLowerCase()
  let i = 0
  for (let at = low.indexOf(word); at >= 0; at = low.indexOf(word, at + word.length)) {
    if (at > i) parts.push({ s: text.slice(i, at), hit: false })
    parts.push({ s: text.slice(at, at + word.length), hit: true })
    i = at + word.length
  }
  if (i < text.length) parts.push({ s: text.slice(i), hit: false })
  return (
    <>
      {parts.map((p, k) =>
        p.hit ? (
          <mark key={k} className="rounded bg-yellow-200 px-0.5 text-inherit">
            {p.s}
          </mark>
        ) : (
          <Fragment key={k}>{p.s}</Fragment>
        ),
      )}
    </>
  )
}

/** "2 sows with “appetite” in their last health check" / "No sow matches …". */
export function HealthSearchLine({ found, shown, q }: { found: number; shown: number; q: string }) {
  const { t } = useLanguage()
  const w = q.trim()
  if (!w || (found === 0 && shown > 0)) return null
  return (
    <p data-testid="health-search-line" className="mt-2 inline-block px-1 text-xs font-medium text-neutral-600">
      {found > 0
        ? t(found === 1 ? 'healthSearchFoundOne' : 'healthSearchFound', { n: found, w })
        : t('healthSearchNone', { w })}
    </p>
  )
}

/** Her health badge (Attention / Monitoring / Normal) — the same badge as on
 *  her Health Assessment card. */
export function HealthBadge({ risk }: { risk: RiskLevel }) {
  const { t } = useLanguage()
  const cfg = RISK_STYLES[risk]
  return (
    <span
      data-testid="sow-health-badge"
      className={`inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${cfg.bg} ${cfg.border} ${cfg.text}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${cfg.dot}`} />
      {t(cfg.shortLabelKey)}
    </span>
  )
}
