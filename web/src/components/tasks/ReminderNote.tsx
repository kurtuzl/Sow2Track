import { Bell } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

interface ReminderNoteProps {
  /** "Kurtaker gets a reminder before 6:00 AM." / "You'll be reminded at …" */
  text: string
  /** Opens Notification Timing (Settings). */
  onChange: () => void
}

/** Who gets reminded and when — a soft box like the form's info box, with a
 *  link to change the reminder time in Settings. */
export function ReminderNote({ text, onChange }: ReminderNoteProps) {
  const { t } = useLanguage()
  return (
    <div
      data-testid="heat-task-reminder-hint"
      className="mt-1 flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5"
    >
      <Bell className="mt-0.5 size-4 flex-shrink-0 text-blue-600" />
      <div className="min-w-0 text-xs">
        <p className="font-medium text-blue-900">{text}</p>
        <p className="mt-0.5 text-blue-700">
          {t('reminderSettingsLine')}{' '}
          <button
            type="button"
            data-testid="reminder-change-link"
            onClick={onChange}
            className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
          >
            {t('changeLink')}
          </button>
        </p>
      </div>
    </div>
  )
}
