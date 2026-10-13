import { useEffect, useState } from 'react'
import { Settings as SettingsIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import {
  getMyProfile,
  updateMyProfile,
  type NotificationSettings,
} from '../../lib/api/users'
import { NotificationTimingModal } from './NotificationTimingModal'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

interface NotificationSettingsModalProps {
  onClose: () => void
  /** Open straight on Notification Timing (from a task form's "Change"). */
  timingOnly?: boolean
}

const DEFAULT_SETTINGS: NotificationSettings = {
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  heatCheckReminders: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 15,
}

type ToggleKey = keyof Pick<
  NotificationSettings,
  'farrowingReminders' | 'taskReminders' | 'sowAttentionAlerts' | 'caretakerActivity' | 'heatCheckReminders'
>

// Descriptions exactly as the Figma prototype's `notificationOptions` array.
// Web has no Caretaker experience (the whole app is Owner-only — confirmed
// elsewhere in this codebase), so the "Owner" branch is always the one shown;
// `ownerOnly` items (Caretaker Activity) are therefore always visible too.
const OPTIONS: {
  key: ToggleKey
  labelKey: TranslationKey
  descriptionKey: TranslationKey
}[] = [
  {
    key: 'farrowingReminders',
    labelKey: 'farrowingRemindersLabel',
    descriptionKey: 'farrowingRemindersDesc',
  },
  {
    key: 'taskReminders',
    labelKey: 'taskRemindersLabel',
    descriptionKey: 'taskRemindersDesc',
  },
  {
    key: 'sowAttentionAlerts',
    labelKey: 'sowAttentionAlertsLabel',
    descriptionKey: 'sowAttentionAlertsDesc',
  },
  {
    key: 'caretakerActivity',
    labelKey: 'caretakerActivityLabel',
    descriptionKey: 'caretakerActivityDesc',
  },
  {
    key: 'heatCheckReminders',
    labelKey: 'heatCheckRemindersLabel',
    descriptionKey: 'heatCheckRemindersDesc',
  },
]

// Figma Make `NotificationSettingsModal` — Phase 2: persists via
// PATCH /api/users/me instead of the prototype's localStorage. The four
// toggles and their exact labels/descriptions are unchanged from the
// prototype; neither this modal nor Notification Timing triggers any actual
// notification delivery yet.
//
// This modal owns the single `settings` draft for the whole notification
// settings form, including the fields NotificationTimingModal edits
// (farrowingPrepDays/taskReminderMinutes) — passed down as props, never
// fetched or saved independently by that modal. See NotificationTimingModal's
// own top-of-file comment for why (a prior lost-update bug).
export function NotificationSettingsModal({ onClose, timingOnly = false }: NotificationSettingsModalProps) {
  const { t } = useLanguage()
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showTiming, setShowTiming] = useState(false)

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

  function handleToggle(key: ToggleKey) {
    // Heat check reminders may be missing on an older account: that means on.
    setSettings((prev) => ({ ...prev, [key]: prev[key] === false }))
  }

  // Saves the whole form; then closes this window (or just Timing).
  async function handleSave(after: () => void = onClose) {
    setSaving(true)
    try {
      await updateMyProfile({ notificationSettings: settings })
      toast.success(t('notificationSettingsSaved'))
      after()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotSaveNotificationSettings'),
      )
    } finally {
      setSaving(false)
    }
  }

  // Opened from a form's "Change" link: just the Timing window — saving or
  // closing it returns to the form.
  if (timingOnly) {
    return loading ? null : (
      <NotificationTimingModal
        settings={settings}
        onChange={setSettings}
        onClose={onClose}
        saving={saving}
        onSave={() => handleSave(onClose)}
      />
    )
  }

  return (
    <Modal open onClose={onClose} title={t('notificationSettingsRowLabel')}>
      <div className="space-y-4 p-6">
        {OPTIONS.map((option) => (
          <div
            key={option.key}
            className="flex items-start justify-between border-b border-neutral-100 py-3 last:border-0"
          >
            <div className="flex-1 pr-4">
              <div className="font-medium text-neutral-900">{t(option.labelKey)}</div>
              <div className="mt-1 text-sm text-neutral-600">{t(option.descriptionKey)}</div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleToggle(option.key)}
              role="switch"
              aria-checked={settings[option.key] !== false}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                settings[option.key] !== false ? 'bg-emerald-600' : 'bg-neutral-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
                  settings[option.key] !== false ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setShowTiming(true)}
          className="flex w-full items-center justify-between rounded-xl border-2 border-neutral-200 px-4 py-3 transition-colors hover:border-emerald-500"
        >
          <div className="flex items-center gap-3">
            <SettingsIcon className="size-5 text-neutral-600" />
            <span className="font-medium text-neutral-900">{t('notificationTimingLabel')}</span>
          </div>
          <span className="text-sm text-neutral-500">{t('configureArrow')}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => handleSave()}
          className="mt-6 w-full rounded-xl bg-emerald-600 py-4 font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t('saveSettingsButton')}
        </button>
      </div>

      {showTiming && (
        <NotificationTimingModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setShowTiming(false)}
          saving={saving}
          onSave={() => handleSave(() => setShowTiming(false))}
        />
      )}
    </Modal>
  )
}
