import { useState } from 'react'
import { History } from 'lucide-react'
import { Modal, ModalFooter } from '../ui/Modal'
import { useLanguage } from '../../hooks/useLanguage'
import { formatReadableDate } from '../../lib/dates'
import { PIGLET_COLS, SOW_COLS, timingLabelOf } from '../../lib/vaccinationTimeline'
import type { PreviousPlan, PreviousPlanItem } from '../../lib/types'
import type { TranslationKey } from '../../lib/i18n/translations'

const keyOf = (i: PreviousPlanItem) => `${i.type}|${i.timingKey}|${i.name.toLowerCase()}`

/** Which group an item is listed under. */
function groupOf(item: PreviousPlanItem): TranslationKey {
  if (item.type === 'piglet') return 'vaxPigletViewLabel'
  const col = SOW_COLS.find((c) => c.key === item.timingKey)
  if (!col || col.offsetDays < 0) return 'beforeFarrowingPhase'
  return col.offsetDays === 0 ? 'farrowingPhase' : 'afterFarrowingPhase'
}

const GROUPS: TranslationKey[] = ['beforeFarrowingPhase', 'farrowingPhase', 'afterFarrowingPhase', 'vaxPigletViewLabel']

/**
 * "Use last cycle's plan?" — what the Owner planned for this sow's last
 * farrowed cycle, all ticked; one tap plans the ticked ones on her new
 * pregnancy (moved to this cycle's dates).
 */
export function UsePreviousPlanModal({
  open,
  sowNumber,
  plan,
  onClose,
  onApply,
}: {
  open: boolean
  sowNumber: string
  plan: PreviousPlan | null
  onClose: () => void
  onApply: (items: PreviousPlanItem[]) => Promise<boolean>
}) {
  const { t, language } = useLanguage()
  const items = plan?.items ?? []
  // Everything ticked by default; un-ticked keys are remembered.
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const picked = items.filter((i) => !unticked.has(keyOf(i)))

  function toggle(item: PreviousPlanItem) {
    setUnticked((prev) => {
      const next = new Set(prev)
      if (next.has(keyOf(item))) next.delete(keyOf(item))
      else next.add(keyOf(item))
      return next
    })
  }

  async function apply() {
    setSaving(true)
    const ok = await onApply(picked)
    setSaving(false)
    if (ok) setUnticked(new Set())
  }

  const whenOf = (item: PreviousPlanItem) => {
    const slot = timingLabelOf(item.type === 'piglet' ? PIGLET_COLS : SOW_COLS, item.timingKey) ?? ''
    return item.scheduledDate
      ? `${slot} · ${formatReadableDate(item.scheduledDate, language)}`
      : `${slot} · ${t('previousPlanDatedAtFarrowing')}`
  }

  return (
    <Modal
      open={open && Boolean(plan)}
      onClose={onClose}
      title={t('previousPlanTitle', { sow: sowNumber })}
      description={t('previousPlanSubtitle')}
    >
      <div data-testid="previous-plan-modal" className="space-y-4 px-6 py-5">
        {GROUPS.map((group) => {
          const inGroup = items.filter((i) => groupOf(i) === group)
          if (inGroup.length === 0) return null
          return (
            <section key={group} data-testid={`previous-plan-group-${group}`}>
              <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-neutral-400">{t(group)}</h3>
              <ul className="space-y-1.5">
                {inGroup.map((item) => (
                  <li key={keyOf(item)}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-neutral-200 px-3 py-2.5 hover:bg-neutral-50">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-emerald-600"
                        checked={!unticked.has(keyOf(item))}
                        onChange={() => toggle(item)}
                        aria-label={item.name}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-neutral-900">{item.name}</span>
                        <span className="block text-xs text-neutral-500">{whenOf(item)}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <ModalFooter inset={5}>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-neutral-300 py-2.5 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {t('notNow')}
            </button>
            <button
              type="button"
              data-testid="previous-plan-apply"
              disabled={saving || picked.length === 0}
              onClick={() => void apply()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <History className="size-4" />
              {t('previousPlanApply', { n: picked.length })}
            </button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
