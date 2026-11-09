import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, Info } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

/** The "Short list" switch — same look as "Group by pen". */
export function ShortListSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      data-testid="short-list"
      onClick={() => onChange(!on)}
      className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
    >
      <span className={`relative h-5 w-9 flex-shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-600' : 'bg-neutral-300'}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
      {t('shortList')}
    </button>
  )
}

/** Shown once, the first time Short list is on. */
export function ShortListTip({ onOk, boars = false }: { onOk: () => void; boars?: boolean }) {
  const { t } = useLanguage()
  return (
    <div
      data-testid="short-list-tip"
      className="mb-3 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800"
    >
      <Info className="size-4 flex-shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{t(boars ? 'shortListTipBoar' : 'shortListTip')}</span>
      <button
        type="button"
        data-testid="short-list-tip-ok"
        onClick={onOk}
        className="flex-shrink-0 rounded-lg bg-blue-600 px-3 py-1 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
      >
        {t('ok')}
      </button>
    </div>
  )
}

/** "5 sows" (or "5 boars") above the rows. */
export function ShortListCount({ n, boars = false }: { n: number; boars?: boolean }) {
  const { t } = useLanguage()
  const key = boars
    ? n === 1 ? 'shortListCountBoarOne' : 'shortListCountBoars'
    : n === 1 ? 'shortListCountOne' : 'shortListCount'
  return <p className="mb-2 text-xs text-neutral-500">{t(key, { n })}</p>
}

/** Her real card, opened from its row — untouched, with "▴ Hide" above it. */
export function OpenCard({ id, onHide, children }: { id: string; onHide: () => void; children: ReactNode }) {
  const { t } = useLanguage()
  return (
    <div data-testid={`short-open-${id}`} className="max-w-md">
      <div className="mb-1.5 flex justify-end">
        <button
          type="button"
          data-testid={`short-hide-${id}`}
          onClick={onHide}
          className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-neutral-500 transition-colors hover:bg-neutral-50"
        >
          <ChevronUp className="size-3.5" aria-hidden="true" />
          {t('hideCard')}
        </button>
      </div>
      {children}
    </div>
  )
}

/** The ▾ at the end of a row. */
export function RowChevron() {
  return <ChevronDown className="size-4 flex-shrink-0 text-neutral-400" aria-hidden="true" />
}
