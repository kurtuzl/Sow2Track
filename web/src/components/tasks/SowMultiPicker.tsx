import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { useSowStages } from '../../hooks/useSowStages'
import { SowStageChip } from '../sows/SowStageChip'
import { compareSowTags } from '../../lib/sowOrder'
import type { Sow } from '../../lib/types'

interface Props {
  /** The farm's active sows — any of them can be picked. */
  sows: Sow[]
  value: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}

// "Which sow? (Optional)" for a plain task — the same searchable multi-select
// as the Tasks page's Create Task (Select All / Clear All, each sow's stage),
// picked sows shown as removable tags. One task is made per picked sow.
export function SowMultiPicker({ sows, value, onChange, disabled }: Props) {
  const { t } = useLanguage()
  const stageOf = useSowStages()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handler(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // By tag, numbers counted (2 before 10).
  const filtered = sows
    .filter(
      (s) => s.tagId.toLowerCase().includes(search.toLowerCase()) || s.breed.toLowerCase().includes(search.toLowerCase()),
    )
    .sort(compareSowTags)
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <div ref={ref} className="relative" data-testid="caretaker-task-sows">
      <label className="mb-1.5 block text-sm font-medium text-neutral-700">
        {t('relatedSowsLabel')} <span className="font-normal text-neutral-400">({t('optional')})</span>
      </label>

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent ${
          open ? 'border-emerald-500 ring-2 ring-emerald-500' : 'border-neutral-300 hover:border-neutral-400'
        }`}
      >
        <span className={value.length === 0 ? 'text-neutral-400' : 'text-neutral-900'}>
          {value.length === 0
            ? t('selectSowsPlaceholder')
            : t(value.length === 1 ? 'sowsSelectedCountOne' : 'sowsSelectedCountMany', { n: value.length })}
        </span>
        <ChevronDown
          className={`size-4 flex-shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.map((id) => {
            const sow = sows.find((s) => s.id === id)
            if (!sow) return null
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 py-1 pl-2.5 pr-1 text-xs font-medium text-emerald-700"
              >
                {sow.tagId}
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  className="rounded p-0.5 transition-colors hover:bg-emerald-100"
                  aria-label={t('removeSowAria', { tag: sow.tagId })}
                >
                  <X className="size-3" />
                </button>
              </span>
            )
          })}
        </div>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg">
          <div className="space-y-2 border-b border-neutral-100 p-2.5">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchSowsPlaceholder')}
                className="w-full rounded-lg border border-neutral-200 py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onChange(filtered.map((s) => s.id))}
                className="flex-1 rounded-lg bg-emerald-50 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
              >
                {t('selectAll')}
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                className="flex-1 rounded-lg bg-neutral-50 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100"
              >
                {t('clearAll')}
              </button>
            </div>
          </div>

          <ul className="max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-4 py-4 text-center text-xs text-neutral-400">{t('noSowsFoundShort')}</li>
            ) : (
              <>
                <li className="sticky top-0 z-10 bg-neutral-50 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  {t('ctSowTabAll')} ({filtered.length})
                </li>
                {filtered.map((sow) => {
                  const selected = value.includes(sow.id)
                  return (
                    <li key={sow.id}>
                      <button
                        type="button"
                        onClick={() => toggle(sow.id)}
                        data-testid={`sow-option-${sow.id}`}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-neutral-50"
                      >
                        <div
                          className={`flex size-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
                            selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300 bg-white'
                          }`}
                        >
                          {selected && <Check className="size-2.5 text-white" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-medium text-neutral-900">{sow.tagId}</span>
                          <span className="ml-1.5 text-xs text-neutral-400">· {sow.breed || '—'}</span>
                        </div>
                        {stageOf(sow.id) ? (
                          <SowStageChip stage={stageOf(sow.id)!} size="sm" />
                        ) : (
                          <span
                            className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              sow.status === 'In Gestation' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {t(sow.status === 'In Gestation' ? 'inGestation' : 'openStatus')}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
