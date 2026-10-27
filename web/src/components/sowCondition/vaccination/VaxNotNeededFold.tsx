import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useLanguage } from '../../../hooks/useLanguage'
import { NOT_NEEDED_TAG_KEY } from '../../../lib/notNeeded'
import type { NotNeededReason, VaccinationRecord } from '../../../lib/types'
import { VaxRecordCard } from './VaxRecordCard'

/** A section's plans that were never done and aren't needed any more —
 *  folded in one row under its timeline ("3 plans not needed · Sow died");
 *  tap to see each by name, with the day it was planned. View only. */
export function VaxNotNeededFold({ records, testId }: { records: VaccinationRecord[]; testId: string }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  if (records.length === 0) return null
  const reasons = [...new Set(records.map((r) => r.notNeededReason).filter(Boolean))] as NotNeededReason[]
  const sorted = [...records].sort((a, b) => (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? ''))
  return (
    <div data-testid={testId} className="border-t border-neutral-100 px-4 py-3">
      <button
        type="button"
        aria-expanded={open}
        data-testid={`${testId}-toggle`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-3 py-2 text-left text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100"
      >
        <ChevronRight
          aria-hidden="true"
          className={`size-3.5 flex-shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-90' : ''}`}
        />
        <span className="flex-1">
          {records.length === 1 ? t('vaxNotNeededFoldOne') : t('vaxNotNeededFold', { n: records.length })}
        </span>
        {reasons.map((reason) => (
          <span
            key={reason}
            className="whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700"
          >
            {t(NOT_NEEDED_TAG_KEY[reason])}
          </span>
        ))}
      </button>
      {open && (
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((record) => (
            <VaxRecordCard
              key={record.id}
              record={record}
              readOnly
              busy={false}
              onComplete={() => {}}
              onUndo={() => {}}
              onEdit={() => {}}
              onDelete={() => {}}
            />
          ))}
        </div>
      )}
    </div>
  )
}
