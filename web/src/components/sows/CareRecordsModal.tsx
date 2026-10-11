import { Modal } from '../ui/Modal'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDate } from '../../lib/dates'
import { CARE_STATUS_TONE, addedByLabelOf, careCountsOf, type CareGroup, type CareItem } from '../../lib/careSummary'
import type { TranslationKey } from '../../lib/i18n/translations'
import { CATEGORY_STYLES } from '../sowCondition/vaccination/categoryStyles'

const GROUPS: { key: CareGroup; label: TranslationKey }[] = [
  { key: 'before', label: 'beforeFarrowingPhase' },
  { key: 'after', label: 'afterFarrowingPhase' },
  { key: 'piglets', label: 'vaxPigletViewLabel' },
]

/** Reproductive History → one cycle's vaccination / medication / practice
 *  records, view only — grouped like the Health page, with when and by whom
 *  each was done, and what was missed. Only that cycle's records. */
export function CareRecordsModal({
  cycleNumber,
  items,
  onClose,
}: {
  cycleNumber: number
  items: CareItem[]
  onClose: () => void
}) {
  const { t } = useLanguage()
  const counts = careCountsOf(items)
  return (
    <Modal open onClose={onClose} title={t('careRecordsTitle', { n: cycleNumber })} size="2xl">
      <div data-testid="care-records-modal" className="space-y-5 p-6">
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">{t('careNoRecords')}</p>
        ) : (
          <>
            <p className="text-sm text-neutral-600">
              {t('careDoneCount', { done: counts.done, total: counts.total })}
              {counts.missed > 0 && <span className="ml-2 font-semibold text-neutral-500">· {t('careMissedCount', { n: counts.missed })}</span>}
            </p>
            {GROUPS.map(({ key, label }) => {
              const rows = items.filter((i) => i.group === key)
              if (rows.length === 0) return null
              return (
                <div key={key}>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-neutral-400">{t(label)}</p>
                  <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
                    {rows.map(({ record, status, timingLabel, date }) => {
                      const Icon = CATEGORY_STYLES[record.category].Icon
                      return (
                        <li key={record.id} className="flex items-start gap-3 px-3 py-2.5">
                          <Icon className="mt-0.5 size-4 flex-shrink-0 text-neutral-400" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-neutral-900">{record.name}</p>
                            <p className="text-xs text-neutral-500">
                              {[
                                timingLabel,
                                date ? formatDate(date) : null,
                                record.completed ? record.completedBy : null,
                                t(addedByLabelOf(record).key, addedByLabelOf(record).values),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {record.completionNotes && (
                              <p className="mt-0.5 text-xs italic text-neutral-500">{record.completionNotes}</p>
                            )}
                          </div>
                          <span
                            className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${CARE_STATUS_TONE[status.kind]}`}
                          >
                            {t(status.label.key, status.label.values)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </>
        )}
      </div>
    </Modal>
  )
}
