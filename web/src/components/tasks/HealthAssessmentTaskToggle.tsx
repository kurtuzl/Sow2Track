import { ClipboardCheck } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { HEALTH_MONITORING_CATEGORY } from '../../lib/healthAssessmentTasks'
import type { TaskCategory } from '../../lib/types'

interface Props {
  category: TaskCategory
  checked: boolean
  onChange: (checked: boolean) => void
}

/** Opt-in "Health Risk Assessment task" switch inside the existing Create
 *  Task forms — only offered for the Health Monitoring category, so other
 *  Health Monitoring tasks stay ordinary unless the Owner ticks it. */
export function HealthAssessmentTaskToggle({ category, checked, onChange }: Props) {
  const { t } = useLanguage()
  if (category !== HEALTH_MONITORING_CATEGORY) return null
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 flex-shrink-0 accent-emerald-600"
      />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
          <ClipboardCheck className="size-4" />
          {t('healthAssessmentTaskToggle')}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-emerald-700">
          {t('healthAssessmentTaskToggleHelp')}
        </span>
      </span>
    </label>
  )
}
