import { useState } from 'react'
import { Modal, ModalFooter } from '../ui/Modal'
import { DateField } from '../ui/DateField'
import { useLanguage } from '../../hooks/useLanguage'
import { getTodayString } from '../../lib/dates'
import { LOST_REASON_KEYS } from '../../lib/gestation'
import type { Breeding, LostReason } from '../../lib/types'

const CHOICES: LostReason[] = ['returned-to-heat', 'aborted', 'other']

/**
 * "Pregnancy lost?" on a confirmed card — she came back into heat or
 * aborted before farrowing. Kept as a failed breeding (she moves to Needs
 * Rebreeding), never deleted.
 */
export function PregnancyLostModal({
  breeding,
  onClose,
  onSave,
}: {
  breeding: Breeding
  onClose: () => void
  onSave: (input: { lostDate: string; reason: LostReason }) => Promise<boolean>
}) {
  const { t } = useLanguage()
  const [lostDate, setLostDate] = useState(getTodayString())
  const [reason, setReason] = useState<LostReason | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!reason || !lostDate) return
    setSaving(true)
    const ok = await onSave({ lostDate, reason })
    if (!ok) setSaving(false)
  }

  return (
    <Modal open onClose={onClose} title={t('pregnancyLostTitle', { sow: breeding.sowNumber })}>
      <div data-testid="pregnancy-lost-modal" className="space-y-4 p-6">
        <p className="text-sm text-neutral-500">{t('pregnancyLostHint')}</p>
        <DateField
          label={t('pregnancyLostDate')}
          required
          value={lostDate}
          onChange={setLostDate}
          minDate={breeding.breedingDate}
          maxDate={getTodayString()}
        />
        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium text-neutral-700">{t('pregnancyLostReason')}</legend>
          <div className="space-y-1.5">
            {CHOICES.map((value) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                  reason === value ? 'border-red-300 bg-red-50 text-red-800' : 'border-neutral-200 text-neutral-800 hover:bg-neutral-50'
                }`}
              >
                <input
                  type="radio"
                  name="lost-reason"
                  className="accent-red-600"
                  checked={reason === value}
                  onChange={() => setReason(value)}
                />
                {t(LOST_REASON_KEYS[value])}
              </label>
            ))}
          </div>
        </fieldset>
        <ModalFooter>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-neutral-300 py-2.5 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              data-testid="pregnancy-lost-save"
              disabled={saving || !reason || !lostDate}
              onClick={() => void save()}
              className="flex-1 rounded-xl bg-red-600 py-2.5 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('markPregnancyLost')}
            </button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
