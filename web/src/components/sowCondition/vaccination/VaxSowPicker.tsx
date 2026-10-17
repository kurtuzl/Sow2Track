import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { SowHeadIcon } from '../../icons/PigIcons'
import { formatDate } from '../../../lib/dates'

/** One sow in the picker: her stage (and day in it) and her care that needs
 *  doing — overdue, or due within a week. */
export interface VaxSowOption {
  id: string
  tagId: string
  breed: string
  /** 'nursing': not in a cycle (or bred, not confirmed) while her last
   *  litter still nurses. */
  stage: 'gestation' | 'lactating' | 'nursing' | 'none'
  /** Day of gestation / lactation (stage 'none': null). */
  day: number | null
  /** 'nursing' and bred again: her new breeding date. */
  bredOn?: string | null
  overdue: number
  dueSoon: number
}

const STAGE = {
  gestation: { dot: 'bg-emerald-500', text: 'text-emerald-700', key: 'inGestationSectionTitle' },
  lactating: { dot: 'bg-pink-500', text: 'text-pink-700', key: 'lactatingSectionTitle' },
  nursing: { dot: 'bg-pink-500', text: 'text-pink-700', key: 'vaxPigletsNursing' },
  none: { dot: 'bg-blue-500', text: 'text-blue-700', key: 'notInGestationSectionTitle' },
} as const

function StageText({ o }: { o: VaxSowOption }) {
  const { t } = useLanguage()
  const s = STAGE[o.stage]
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${s.text}`}>
      <span className={`size-2 rounded-full ${s.dot}`} aria-hidden="true" />
      {t(s.key)}
      {o.bredOn ? (
        <span className="font-medium opacity-80">· {t('vaxBredAgainOn', { date: formatDate(o.bredOn) })}</span>
      ) : (
        o.day !== null && <span className="font-medium opacity-80">· {t('vaxDayN', { n: o.day })}</span>
      )}
    </span>
  )
}

function CareBadges({ o }: { o: VaxSowOption }) {
  const { t } = useLanguage()
  return (
    <>
      {o.overdue > 0 && (
        <span className="whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
          {t('vaxOverdueCount', { n: o.overdue })}
        </span>
      )}
      {o.dueSoon > 0 && (
        <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
          {t('vaxDueWeekCount', { n: o.dueSoon })}
        </span>
      )}
    </>
  )
}

/** Select Sow: a button showing the picked sow (tag, breed, stage, care that
 *  needs doing) that opens a searchable list grouped by stage, in the order
 *  given (the sow that needs you soonest first). */
export function VaxSowPicker({
  options,
  value,
  onChange,
  label,
}: {
  options: VaxSowOption[]
  value: string
  onChange: (id: string) => void
  label: string
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const picked = options.find((o) => o.id === value) ?? null

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const shown = options.filter((o) => !q || o.tagId.toLowerCase().includes(q) || o.breed.toLowerCase().includes(q))
    return (['gestation', 'lactating', 'nursing', 'none'] as const)
      .map((stage) => ({ stage, list: shown.filter((o) => o.stage === stage) }))
      .filter((g) => g.list.length > 0)
  }, [options, query])

  return (
    <div ref={ref} className="relative min-w-[200px] flex-1">
      <button
        type="button"
        data-testid="vax-sow-picker"
        data-value={value}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v)
          setQuery('')
        }}
        className={`flex w-full items-center gap-3 rounded-xl border bg-white px-4 py-2.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
          open ? 'border-emerald-500 ring-2 ring-emerald-500' : 'border-neutral-200 hover:border-neutral-300'
        }`}
      >
        <SowHeadIcon className="size-5 flex-shrink-0 text-neutral-500" aria-hidden="true" />
        {picked ? (
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-sm font-bold text-neutral-900">{picked.tagId}</span>
            <span className="text-sm text-neutral-500">{picked.breed || '—'}</span>
            <StageText o={picked} />
            <CareBadges o={picked} />
          </span>
        ) : (
          <span className="flex-1 text-sm text-neutral-400">{t('selectSow')}</span>
        )}
        <ChevronDown className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg">
          <div className="border-b border-neutral-100 p-2.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <input
                autoFocus
                data-testid="vax-sow-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('vaxSearchSowPlaceholder')}
                className="w-full rounded-lg border border-neutral-200 py-2 pl-8 pr-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
          <div role="listbox" aria-label={label} className="max-h-80 overflow-y-auto py-1">
            {groups.length === 0 && <p className="px-4 py-3 text-sm text-neutral-500">{t('vaxNoSowMatches')}</p>}
            {groups.map((g) => (
              <div key={g.stage}>
                <p className={`px-4 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider ${STAGE[g.stage].text}`}>
                  {t(STAGE[g.stage].key)}
                </p>
                {g.list.map((o) => {
                  const selected = o.id === value
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-testid={`vax-sow-option-${o.id}`}
                      onClick={() => {
                        onChange(o.id)
                        setOpen(false)
                      }}
                      className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-left transition-colors ${
                        selected ? 'bg-emerald-50' : 'hover:bg-neutral-50'
                      }`}
                    >
                      <span className="min-w-[96px] text-sm font-bold text-neutral-900">{o.tagId}</span>
                      <span className="min-w-[80px] text-sm text-neutral-500">{o.breed || '—'}</span>
                      {o.day !== null && (
                        <span className={`text-xs font-semibold ${STAGE[o.stage].text}`}>{t('vaxDayN', { n: o.day })}</span>
                      )}
                      <span className="ml-auto flex gap-1.5">
                        <CareBadges o={o} />
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
