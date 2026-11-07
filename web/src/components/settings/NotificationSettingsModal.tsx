import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { CheckSquare, ClipboardCheck, Clock, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { HealthIcon } from '../icons/HealthIcon'
import { SowWithPigletIcon } from '../icons/PigIcons'
import {
  getMyProfile,
  updateMyProfile,
  type NotificationSettings,
} from '../../lib/api/users'
import { useLanguage } from '../../hooks/useLanguage'
import { reminderHourLabel } from '../../lib/pregnancyCheck'
import { MenuSelect } from '../../components/ui/MenuSelect'
import { WebPushBox } from './WebPushBox'

interface NotificationSettingsModalProps {
  onClose: () => void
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

/** Morning hours offered for heat check reminders (the feeding round). */
const HEAT_REMINDER_HOURS = [5, 6, 7, 8, 9]

type Icon = ComponentType<SVGProps<SVGSVGElement>>

// Notification Settings — one window, one Save (timing used to be a second
// "Notification Timing" window). Grouped Sows / Work / Team, each switch
// with its own timing right under it (greyed while off). "Right away" and
// "when overdue" are plain words, not fake controls. Web is the Owner's, so
// Team (Caretaker updates) always shows. Same as the phone's sheet.
export function NotificationSettingsModal({ onClose }: NotificationSettingsModalProps) {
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

  // Missing on an older account (heat check reminders) means on.
  const isOn = (key: ToggleKey) => settings[key] !== false

  function handleToggle(key: ToggleKey) {
    setSettings((prev) => ({ ...prev, [key]: prev[key] === false }))
  }

  async function handleSave() {
    setSaving(true)
    try {
      await updateMyProfile({ notificationSettings: settings })
      toast.success(t('notificationSettingsSaved'))
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('couldNotSaveNotificationSettings'))
    } finally {
      setSaving(false)
    }
  }

  function row(key: ToggleKey, icon: Icon, label: string, description: string, timing?: ReactNode) {
    const on = isOn(key)
    const RowIcon = icon
    return (
      <div key={key} data-testid={`ns-${key}`} className="border-b border-neutral-100 py-3 last:border-0">
        <div className="flex items-start gap-3">
          <span className="flex size-8 flex-shrink-0 items-center justify-center rounded-[9px] bg-emerald-50 text-emerald-600">
            <RowIcon className="size-[17px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-neutral-900">{label}</div>
            <div className="mt-0.5 text-sm text-neutral-600">{description}</div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleToggle(key)}
            role="switch"
            aria-checked={on}
            aria-label={label}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
              on ? 'bg-emerald-600' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
                on ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
        {timing && (
          <fieldset disabled={!on} className={`mt-2 pl-11 transition-opacity ${on ? '' : 'opacity-50'}`}>
            {timing}
          </fieldset>
        )}
      </div>
    )
  }

  function picker(label: string, select: ReactNode, note?: string) {
    return (
      <>
        <label className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
          {label}
          {select}
        </label>
        {note && <p className="mt-1 text-xs text-neutral-500">{note}</p>}
      </>
    )
  }

  const group = (title: string) => (
    <h3 className="mb-1 mt-4 text-[11px] font-bold uppercase tracking-wider text-neutral-600 first:mt-0">{title}</h3>
  )

  return (
    <Modal open onClose={onClose} title={t('notificationSettingsRowLabel')}>
      <div className="p-6">
        {/* Pop-ups in this browser (Web push), then which ones: the switches. */}
        <WebPushBox />
        {group(t('nsGroupSows'))}
        {row(
          'farrowingReminders',
          SowWithPigletIcon,
          t('nsFarrowLabel'),
          t('nsFarrowOwnerDesc'),
          picker(
            t('nsRemindAt'),
            <MenuSelect
              ariaLabel={t('farrowingReminderLabel')}
              testId="farrowing-reminder-days"
              highlight
              value={String(settings.farrowingPrepDays)}
              onChange={(v) => setSettings({ ...settings, farrowingPrepDays: parseInt(v, 10) })}
              options={[3, 5, 7, 10, 14].map((n) => ({ value: String(n), label: t('daysBeforeOption', { n }) }))}
            />,
          ),
        )}
        {row(
          'heatCheckReminders',
          ClipboardCheck,
          t('nsHeatLabel'),
          t('nsHeatDesc'),
          picker(
            t('nsAt'),
            <MenuSelect
              ariaLabel={t('heatReminderTimeLabel')}
              testId="heat-reminder-time"
              highlight
              value={String(settings.heatCheckReminderHour ?? 6)}
              onChange={(v) => setSettings({ ...settings, heatCheckReminderHour: parseInt(v, 10) })}
              options={HEAT_REMINDER_HOURS.map((h) => ({ value: String(h), label: reminderHourLabel(h) }))}
            />,
            t('nsHeatTimeNote'),
          ),
        )}
        {row('sowAttentionAlerts', HealthIcon, t('nsAttentionLabel'), t('nsAttentionDesc'))}

        {group(t('nsGroupWork'))}
        {row(
          'taskReminders',
          CheckSquare,
          t('nsTaskLabel'),
          t('nsTaskOwnerDesc'),
          picker(
            t('nsRemindAt'),
            <MenuSelect
              ariaLabel={t('taskReminderLabel')}
              testId="task-reminder-minutes"
              highlight
              value={String(settings.taskReminderMinutes)}
              onChange={(v) => setSettings({ ...settings, taskReminderMinutes: parseInt(v, 10) })}
              options={[
                { value: '0', label: t('atTaskTimeOption') },
                { value: '15', label: t('minutesBeforeOption', { n: 15 }) },
                { value: '30', label: t('minutesBeforeOption', { n: 30 }) },
                { value: '60', label: t('oneHourBeforeOption') },
                { value: '120', label: t('hoursBeforeOption', { n: 2 }) },
              ]}
            />,
          ),
        )}

        {group(t('nsGroupTeam'))}
        {row('caretakerActivity', Users, t('nsCaretakerLabel'), t('nsCaretakerDesc'))}

        {/* When reminders really come — no surprises. */}
        <div className="mt-3 space-y-1 text-xs text-neutral-500">
          <p className="flex items-start gap-1.5" data-testid="ns-quiet-note">
            <Clock className="mt-0.5 size-3.5 flex-shrink-0" aria-hidden="true" />
            {t('nsQuietNote')}
          </p>
          <p className="flex items-start gap-1.5">
            <Users className="mt-0.5 size-3.5 flex-shrink-0" aria-hidden="true" />
            {t('nsOwnerTaskNote')}
          </p>
        </div>

        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void handleSave()}
          className="mt-4 w-full rounded-xl bg-emerald-600 py-4 font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t('saveSettingsButton')}
        </button>
      </div>
    </Modal>
  )
}
