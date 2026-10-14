import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Activity, CheckCircle2, Heart, Syringe, type LucideIcon } from 'lucide-react'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { CARE_STATUS_TONE, careCountsOf, nextCareItem, type CareItem } from '../../lib/careSummary'
import { vaxRecordStatus } from '../../lib/vaccinationTimeline'
import type { VaccinationCategory, VaccinationRecord } from '../../lib/types'

const CATEGORY_ICON: Record<VaccinationCategory, LucideIcon> = {
  vaccine: Syringe,
  medication: Heart,
  practice: Activity,
}

interface Props {
  sowId: string
  sowLabel: string
  /** Before / After Farrowing — this stage's plan. */
  stage: 'before' | 'after'
  items: CareItem[]
  onClose: () => void
  /** A plan was marked done — the card updates. */
  onChanged?: (record: VaccinationRecord) => void
}

/** Tapping the care row on a sow card: her whole plan for this stage at a
 *  glance — done ones ticked, the next one highlighted, overdue in red — with
 *  Mark done on each one that can be done now. Everything else (edit, add,
 *  undo) stays on her full plan (Vaccination & Care). Same as Mobile. */
export function CarePlanOverviewModal({ sowId, sowLabel, stage, items, onClose, onChanged }: Props) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const today = getTodayString()
  const [list, setList] = useState(items)
  const [busyId, setBusyId] = useState<string | null>(null)
  const counts = careCountsOf(list)
  const next = nextCareItem(list)
  const short = (d: string | null) => (d ? formatDisplayDate(d, language).replace(/,? \d{4}$/, '') : '—')

  async function markDone(item: CareItem) {
    setBusyId(item.record.id)
    try {
      const updated = await vaccinationRecordApi.complete(item.record.id)
      setList((prev) =>
        prev.map((i) =>
          i.record.id === updated.id
            ? { ...i, record: updated, status: vaxRecordStatus(updated, { today }) }
            : i,
        ),
      )
      onChanged?.(updated)
      toast.success(t('recordMarkedDone'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotUpdateRecordGeneric'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${sowLabel} · ${t(stage === 'before' ? 'careBeforeTitle' : 'careAfterTitle')}`}
      description={t('careDoneCount', { done: counts.done, total: counts.total })}
    >
      <ul data-testid="care-overview-list" className="divide-y divide-neutral-100 px-6 py-2">
        {list.map((item) => {
          const r = item.record
          const kind = item.status.kind
          const done = kind === 'done'
          const isNext = next?.record.id === r.id
          // Can be done now (its timing window is open) — else its status.
          const canNow = !done && kind !== 'missed' && kind !== 'waiting' && item.status.blockedReason === null
          const Icon = done ? CheckCircle2 : CATEGORY_ICON[r.category] ?? Syringe
          return (
            <li
              key={r.id}
              data-testid={`care-overview-${r.id}`}
              data-next={isNext ? 'true' : undefined}
              className={`flex items-center gap-3 py-3 ${isNext ? '-mx-3 rounded-xl bg-emerald-50/70 px-3' : ''}`}
            >
              <span
                className={`flex size-8 flex-shrink-0 items-center justify-center rounded-full ${
                  done ? 'bg-emerald-50 text-emerald-600' : kind === 'overdue' ? 'bg-red-50 text-red-600' : 'bg-pink-50 text-pink-600'
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${done ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
                  {r.name}
                  {r.type === 'piglet' && <span className="font-normal text-neutral-500"> ({t('vaxPigletViewLabel')})</span>}
                </p>
                <p className="truncate text-xs text-neutral-500">
                  {short(item.date)}
                  {item.timingLabel ? ` · ${item.timingLabel}` : ''}
                  {r.task?.assigneeName && !done ? ` · ${r.task.assigneeName}` : ''}
                  {isNext ? ` · ${t('careOverviewNext')}` : ''}
                </p>
              </div>
              {canNow ? (
                <button
                  type="button"
                  data-testid={`care-overview-done-${r.id}`}
                  onClick={() => void markDone(item)}
                  disabled={busyId === r.id}
                  className="flex flex-shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  {t('markDone')}
                </button>
              ) : (
                <span
                  className={`flex-shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${CARE_STATUS_TONE[kind]}`}
                >
                  {t(item.status.label.key, item.status.label.values)}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <ModalFooter>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            {t('close')}
          </Button>
          <Button
            type="button"
            className="flex-1"
            data-testid="care-overview-open-full"
            onClick={() => navigate('/care', { state: { vaxSowId: sowId } })}
          >
            {t('careOverviewOpenFull')}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  )
}
