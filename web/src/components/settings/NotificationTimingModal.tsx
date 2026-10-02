import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import type { NotificationSettings } from '../../lib/api/users'
import { useLanguage } from '../../hooks/useLanguage'

interface NotificationTimingModalProps {
  /** The parent `NotificationSettingsModal`'s own in-progress draft — the
   *  single source of truth for the whole notification-settings form. This
   *  modal never fetches or holds its own copy. */
  settings: NotificationSettings
  /** Applies a timing change directly to the parent's draft. */
  onChange: (settings: NotificationSettings) => void
  onClose: () => void
}

const SELECT_CLASS =
  'rounded-lg border-0 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500'

// Figma Make `NotificationTimingModal` — Phase 2: persists via
// PATCH /api/users/me, via the parent `NotificationSettingsModal`'s single
// save action — not previously, this modal fetched and PATCHed its own
// independent copy of `notificationSettings`, which raced with the parent's
// own copy (whichever modal saved last silently clobbered the other's
// change). It is now a controlled sub-form: `settings` is the parent's own
// draft, and every edit here is applied immediately to that same draft via
// `onChange`, so there is exactly one notificationSettings value in memory
// and exactly one PATCH (the parent's "Save Settings" button). This modal's
// own "Save Settings" button therefore only closes it — the change it made
// is already live in the shared draft. Task Overdue / Sow Attention stay
// fixed "Immediately", matching the prototype (no control exists there to
// change them).
export function NotificationTimingModal({
  settings,
  onChange,
  onClose,
}: NotificationTimingModalProps) {
  const { t } = useLanguage()

  return (
    <Modal open onClose={onClose} title={t('notificationTimingLabel')}>
      <div className="space-y-6 p-6">
        <div className="border-b border-neutral-100 py-3">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-medium text-neutral-900">{t('farrowingReminderLabel')}</div>
            <select
              value={settings.farrowingPrepDays}
              onChange={(e) =>
                onChange({ ...settings, farrowingPrepDays: parseInt(e.target.value, 10) })
              }
              className={SELECT_CLASS}
            >
              <option value="3">{t('daysBeforeOption', { n: 3 })}</option>
              <option value="5">{t('daysBeforeOption', { n: 5 })}</option>
              <option value="7">{t('daysBeforeOption', { n: 7 })}</option>
              <option value="10">{t('daysBeforeOption', { n: 10 })}</option>
              <option value="14">{t('daysBeforeOption', { n: 14 })}</option>
            </select>
          </div>
          <p className="text-sm text-neutral-500">{t('notifyBeforeFarrowingDate')}</p>
        </div>

        <div className="border-b border-neutral-100 py-3">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-medium text-neutral-900">{t('taskReminderLabel')}</div>
            <select
              value={settings.taskReminderMinutes}
              onChange={(e) =>
                onChange({ ...settings, taskReminderMinutes: parseInt(e.target.value, 10) })
              }
              className={SELECT_CLASS}
            >
              <option value="0">{t('atTaskTimeOption')}</option>
              <option value="15">{t('minutesBeforeOption', { n: 15 })}</option>
              <option value="30">{t('minutesBeforeOption', { n: 30 })}</option>
              <option value="60">{t('oneHourBeforeOption')}</option>
              <option value="120">{t('hoursBeforeOption', { n: 2 })}</option>
            </select>
          </div>
          <p className="text-sm text-neutral-500">{t('notifyBeforeTaskDue')}</p>
        </div>

        <div className="border-b border-neutral-100 py-3">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-medium text-neutral-900">{t('taskOverdueLabel')}</div>
            <span className="rounded-lg bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-500">
              {t('immediatelyLabel')}
            </span>
          </div>
          <p className="text-sm text-neutral-500">{t('notifyAsSoonOverdue')}</p>
        </div>

        <div className="py-3">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-medium text-neutral-900">{t('sowAttentionLabel')}</div>
            <span className="rounded-lg bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-500">
              {t('immediatelyLabel')}
            </span>
          </div>
          <p className="text-sm text-neutral-500">{t('notifyWhenSowNeedsAttention')}</p>
        </div>

        <Button type="button" fullWidth size="lg" onClick={onClose}>
          {t('saveSettingsButton')}
        </Button>
      </div>
    </Modal>
  )
}
