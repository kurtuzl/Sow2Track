import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import {
  getMyProfile,
  updateMyProfile,
  type NotificationSettings,
} from '../../lib/api/users'
import { useLanguage } from '../../hooks/useLanguage'

interface NotificationTimingModalProps {
  onClose: () => void
}

const DEFAULT_SETTINGS: NotificationSettings = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 1440,
}

const SELECT_CLASS =
  'rounded-lg border-0 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500'

// Figma Make `NotificationTimingModal` — Phase 2: persists via
// PATCH /api/users/me instead of the prototype's localStorage. Fetches its
// own copy of the saved settings on open (not the parent modal's in-progress
// toggle draft), exactly like the prototype — each modal reads/saves
// independently. Task Overdue / Sow Attention stay fixed "Immediately",
// matching the prototype (no control exists there to change them).
export function NotificationTimingModal({ onClose }: NotificationTimingModalProps) {
  const { t } = useLanguage()
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    getMyProfile()
      .then((res) => {
        if (!cancelled) setSettings(res.user.notificationSettings)
      })
      .catch(() => {
        // Best-effort — fall back to the defaults already in state.
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSave() {
    setSaving(true)
    try {
      await updateMyProfile({ notificationSettings: settings })
      toast.success(t('notificationTimingSaved'))
      onClose()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveNotificationTiming'),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('notificationTimingLabel')}>
      <div className="space-y-6 p-6">
        <div className="border-b border-neutral-100 py-3">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-medium text-neutral-900">{t('farrowingReminderLabel')}</div>
            <select
              disabled={loading}
              value={settings.farrowingPrepDays}
              onChange={(e) =>
                setSettings({ ...settings, farrowingPrepDays: parseInt(e.target.value, 10) })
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
              disabled={loading}
              value={settings.taskReminderMinutes}
              onChange={(e) =>
                setSettings({ ...settings, taskReminderMinutes: parseInt(e.target.value, 10) })
              }
              className={SELECT_CLASS}
            >
              <option value="0">{t('atTaskTimeOption')}</option>
              <option value="15">{t('minutesBeforeOption', { n: 15 })}</option>
              <option value="30">{t('minutesBeforeOption', { n: 30 })}</option>
              <option value="60">{t('oneHourBeforeOption')}</option>
              <option value="120">{t('hoursBeforeOption', { n: 2 })}</option>
              <option value="1440">{t('oneDayBeforeOption')}</option>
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

        <Button type="button" fullWidth size="lg" loading={saving} onClick={handleSave}>
          {t('saveSettingsButton')}
        </Button>
      </div>
    </Modal>
  )
}
