import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, RotateCcw, User } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '../../hooks/useLanguage'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { formatDate } from '../../lib/dates'
import { CARE_STATUS_TONE, addedByLabelOf, careCountsOf, type CareGroup, type CareItem } from '../../lib/careSummary'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { VaccinationRecord } from '../../lib/types'
import { CATEGORY_STYLES } from '../sowCondition/vaccination/categoryStyles'

const GROUP_LABEL: Record<CareGroup, TranslationKey> = {
  before: 'beforeFarrowingPhase',
  after: 'careSowGroup',
  piglets: 'vaxPigletViewLabel',
}

/** How many rows show before "Show all". */
const PREVIEW = 3

interface Props {
  sowId: string
  /** 'gestation' → Before farrowing care; 'lactating' → After farrowing care. */
  stage: 'gestation' | 'lactating'
  items: CareItem[]
  onRecordChanged: (record: VaccinationRecord) => void
}

/** Sow Details: what this sow needs in her current stage — the next few
 *  first, "Show all" for the rest, with Mark done / Undo. Planning stays on
 *  Vaccination & Care. */
export function StageCareCard({ sowId, stage, items, onRecordChanged }: Props) {
  const { t } = useLanguage()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const counts = careCountsOf(items)
  const groups: CareGroup[] = stage === 'gestation' ? ['before'] : ['after', 'piglets']
  // What's next first (by date), then what's done or missed.
  const open = items
    .filter((i) => !i.record.completed && i.status.kind !== 'missed')
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
  const ordered = [...open, ...items.filter((i) => !open.includes(i))]
  const preview = ordered.slice(0, PREVIEW)
  const hidden = ordered.slice(PREVIEW)

  async function run(record: VaccinationRecord, done: boolean) {
    setBusyId(record.id)
    try {
      const updated = done ? await vaccinationRecordApi.complete(record.id) : await vaccinationRecordApi.undo(record.id)
      onRecordChanged(updated)
      toast.success(t(done ? 'recordMarkedDone' : 'recordUndone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  const row = (item: CareItem) => (
    <CareRow key={item.record.id} item={item} busy={busyId === item.record.id} onRun={run} />
  )

  return (
    <div data-testid="stage-care-card" className="rounded-[18px] border border-neutral-200/80 bg-white px-[22px] py-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-neutral-900">
          {t(stage === 'gestation' ? 'careTitleBefore' : 'careTitleAfter')}
          {items.length > 0 && (
            <span data-testid="care-summary" className="font-medium text-neutral-600">
              {' · '}
              {t('careDoneCount', { done: counts.done, total: counts.total })}
              {counts.overdue > 0 && (
                <span className="font-semibold text-red-600"> · {t('careOverdueCount', { n: counts.overdue })}</span>
              )}
            </span>
          )}
        </h2>
        <Link
          to="/care"
          state={{ vaxSowId: sowId }}
          className="flex items-center gap-1 text-[13px] font-semibold text-emerald-700 hover:text-emerald-800"
        >
          {t('careOpenInHealth')}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl bg-neutral-50 px-4 py-6 text-center">
          <p className="text-sm text-neutral-500">{t('careNothingPlanned')}</p>
          <Link
            to="/care"
            state={{ vaxSowId: sowId }}
            className="mt-2 inline-block text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            {t('carePlanInHealth')}
          </Link>
        </div>
      ) : showAll ? (
        <div className="space-y-4">
          {groups.map((group) => {
            const rows = items.filter((i) => i.group === group)
            if (rows.length === 0) return null
            const groupCounts = careCountsOf(rows)
            return (
              <div key={group}>
                {groups.length > 1 && (
                  <p data-testid={`care-group-${group}`} className="mb-1 text-xs font-bold uppercase tracking-wider text-neutral-500">
                    {t(GROUP_LABEL[group])} · {t('careDoneCount', { done: groupCounts.done, total: groupCounts.total })}
                  </p>
                )}
                <ul>{rows.map(row)}</ul>
              </div>
            )
          })}
          <button
            type="button"
            data-testid="care-show-all"
            onClick={() => setShowAll(false)}
            className="block w-full rounded-xl border border-dashed border-neutral-300 bg-white p-2.5 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            {t('careShowLess')}
          </button>
        </div>
      ) : (
        <>
          <ul>{preview.map(row)}</ul>
          {hidden.length > 0 && (
            <button
              type="button"
              data-testid="care-show-all"
              onClick={() => setShowAll(true)}
              className="mt-2 block w-full rounded-xl border border-dashed border-neutral-300 bg-white p-2.5 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              {t('careShowAll', { n: items.length })} · {hidden.map((i) => i.record.name).join(', ')}
            </button>
          )}
        </>
      )}
    </div>
  )
}

function CareRow({
  item,
  busy,
  onRun,
}: {
  item: CareItem
  busy: boolean
  onRun: (record: VaccinationRecord, done: boolean) => void
}) {
  const { t } = useLanguage()
  const { record, status } = item
  const Icon = CATEGORY_STYLES[record.category].Icon
  const canMarkDone = !record.completed && status.blockedReason === null && status.kind !== 'missed'
  return (
    <li
      data-testid={`care-row-${record.id}`}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-neutral-100 px-1 py-3 first:border-t-0"
    >
      <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-[10px] bg-emerald-50 text-emerald-700">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-neutral-900">{record.name}</p>
        <p className="truncate text-xs text-neutral-500">
          {[item.timingLabel, item.date ? formatDate(item.date) : null].filter(Boolean).join(' · ')}
          {record.task?.assigneeName && !record.completed && (
            <span className="ml-1 inline-flex items-center gap-0.5 text-teal-700">
              · <User className="size-3" /> {record.task.assigneeName}
            </span>
          )}
          {record.completed && record.completedBy && <span className="ml-1">· {record.completedBy}</span>}
          <span className="ml-1">· {t(addedByLabelOf(record).key, addedByLabelOf(record).values)}</span>
        </p>
      </div>
      <span
        data-testid="care-status"
        className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${CARE_STATUS_TONE[status.kind]}`}
      >
        {t(status.label.key, status.label.values)}
      </span>
      {record.completed ? (
        <button
          type="button"
          onClick={() => onRun(record, false)}
          disabled={busy}
          className="flex items-center gap-1 rounded-lg border border-neutral-200 px-2 py-1 text-xs font-semibold text-neutral-600 hover:bg-neutral-50 disabled:opacity-50"
        >
          <RotateCcw className="size-3" />
          {t('undoCompletion')}
        </button>
      ) : (
        canMarkDone && (
          <button
            type="button"
            onClick={() => onRun(record, true)}
            disabled={busy}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Check className="size-3" />
            {t('markDone')}
          </button>
        )
      )}
    </li>
  )
}
