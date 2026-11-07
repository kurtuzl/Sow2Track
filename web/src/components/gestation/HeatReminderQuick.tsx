import { useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { getMyProfile, updateMyProfile } from '../../lib/api/users'
import { reminderHourLabel } from '../../lib/pregnancyCheck'
import { useLanguage } from '../../hooks/useLanguage'
import { MenuSelect } from '../../components/ui/MenuSelect'

/** Morning hours offered for heat check reminders — same as Settings. */
const HOURS = [5, 6, 7, 8, 9]

/** Tapping the reminder line on a card: the heat check reminder time and
 *  on / off — the same setting as Settings → Notifications (all sows). */
export function HeatReminderQuick({
  on,
  hour,
  onClose,
  onSaved,
}: {
  on: boolean
  hour: number
  onClose: () => void
  onSaved: (on: boolean, hour: number) => void
}) {
  const { t } = useLanguage()
  const [enabled, setEnabled] = useState(on)
  const [time, setTime] = useState(hour)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      // Keep every other notification setting as it is.
      const current = (await getMyProfile()).user.notificationSettings ?? {}
      await updateMyProfile({
        notificationSettings: { ...current, heatCheckReminders: enabled, heatCheckReminderHour: time },
      })
      toast.success(t('notificationSettingsSaved'))
      onSaved(enabled, time)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveSettings'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('nsHeatLabel')}>
      <div className="space-y-4 p-6" data-testid="heat-reminder-quick">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('heatReminderTimeLabel')}</span>
          <MenuSelect
            testId="heat-reminder-quick-time"
            ariaLabel={t('heatReminderTimeLabel')}
            size="field"
            value={String(time)}
            disabled={!enabled}
            onChange={(v) => setTime(parseInt(v, 10))}
            options={HOURS.map((h) => ({ value: String(h), label: reminderHourLabel(h) }))}
          />
        </label>
        <label className="flex items-center gap-2.5 text-sm text-neutral-800">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            data-testid="heat-reminder-quick-on"
            className="size-4 accent-emerald-600"
          />
          {t('heatReminderRemindMe')}
        </label>
        <p className="rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-500">{t('heatReminderAllSows')}</p>
        <ModalFooter>
          <div className="grid grid-cols-2 gap-2.5">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button type="button" loading={saving} onClick={() => void save()} data-testid="heat-reminder-quick-save">
              {t('save')}
            </Button>
          </div>
        </ModalFooter>
      </div>
    </Modal>
  )
}
