import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, RotateCcw, User } from 'lucide-react'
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

interface Props {
  sowId: string
  /** 'gestation' → Before Farrowing Care; 'lactating' → After Farrowing Care. */
  stage: 'gestation' | 'lactating'
  /** "Day 80 of 114 · Due Dec 25" / "Day 20 of 37 · Weaning Oct 28". */
  stageLine: string
  items: CareItem[]
  onRecordChanged: (record: VaccinationRecord) => void
}

/** Sow Details: what this sow needs in her current stage — a checklist (not
 *  the wide timeline), with Mark done / Undo. Planning stays on the Health
 *  page ("Open in Health"). */
export function StageCareCard({ sowId, stage, stageLine, items, onRecordChanged }: Props) {
  const { t } = useLanguage()
  const [busyId, setBusyId] = useState<string | null>(null)
  const counts = careCountsOf(items)
  const groups: CareGroup[] = stage === 'gestation' ? ['before'] : ['after', 'piglets']
  // Foldable: the whole card, and each group. A group with nothing left to do
  // starts folded.
  const [open, setOpen] = useState(true)
  const [folded, setFolded] = useState<Set<CareGroup>>(
    () => new Set(groups.filter((g) => !items.some((i) => i.group === g && i.status.kind !== 'done' && i.status.kind !== 'missed'))),
  )
  const toggleGroup = (group: CareGroup) =>
    setFolded((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })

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

  return (
    <div data-testid="stage-care-card" className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <button
          type="button"
          data-testid="care-card-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-start gap-2 text-left"
        >
          <ChevronDown
            className={`mt-0.5 size-4 flex-shrink-0 text-neutral-400 transition-transform ${open ? '' : '-rotate-90'}`}
          />
          <span className="min-w-0">
            <span className="block font-semibold text-neutral-900">
              {t(stage === 'gestation' ? 'careBeforeTitle' : 'careAfterTitle')}
            </span>
            <span className="block text-xs text-neutral-500">{stageLine}</span>
          </span>
        </button>
        <Link
          to="/care"
          state={{ vaxSowId: sowId }}
          className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
        >
          {t('careOpenInHealth')}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {!open ? (
        items.length > 0 && (
          <p data-testid="care-summary" className="mt-2 pl-6 text-sm text-neutral-600">
            {t('careDoneCount', { done: counts.done, total: counts.total })}
            {counts.overdue > 0 && (
              <span className="ml-2 font-semibold text-red-600">· {t('careOverdueCount', { n: counts.overdue })}</span>
            )}
          </p>
        )
      ) : items.length === 0 ? (
        <div className="mt-3 rounded-xl bg-neutral-50 px-4 py-6 text-center">
          <p className="text-sm text-neutral-500">{t('careNothingPlanned')}</p>
          <Link
            to="/care"
            state={{ vaxSowId: sowId }}
            className="mt-2 inline-block text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            {t('carePlanInHealth')}
          </Link>
        </div>
      ) : (
        <>
          <p data-testid="care-summary" className="mb-3 mt-3 text-sm text-neutral-600">
            {t('careDoneCount', { done: counts.done, total: counts.total })}
            {counts.overdue > 0 && (
              <span className="ml-2 font-semibold text-red-600">· {t('careOverdueCount', { n: counts.overdue })}</span>
            )}
          </p>
          <div className="space-y-4">
            {groups.map((group) => {
              const rows = items.filter((i) => i.group === group)
              if (rows.length === 0) return null
              const groupCounts = careCountsOf(rows)
              const isFolded = folded.has(group)
              return (
                <div key={group}>
                  <button
                    type="button"
                    data-testid={`care-group-${group}`}
                    aria-expanded={!isFolded}
                    onClick={() => toggleGroup(group)}
                    className="mb-1.5 flex w-full items-center gap-1.5 text-left"
                  >
                    <ChevronDown
                      className={`size-3.5 text-neutral-400 transition-transform ${isFolded ? '-rotate-90' : ''}`}
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      {t(GROUP_LABEL[group])}
                    </span>
                    <span className="text-xs text-neutral-400">
                      · {t('careDoneCount', { done: groupCounts.done, total: groupCounts.total })}
                    </span>
                  </button>
                  {!isFolded && (
                    <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
                      {rows.map((item) => (
                        <CareRow key={item.record.id} item={item} busy={busyId === item.record.id} onRun={run} />
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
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
    <li data-testid={`care-row-${record.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
      <Icon className="size-4 flex-shrink-0 text-neutral-400" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-neutral-900">{record.name}</p>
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
        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CARE_STATUS_TONE[status.kind]}`}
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
