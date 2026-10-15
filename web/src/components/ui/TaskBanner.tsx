import { CheckCircle2, ClipboardCheck } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

/** The green "Task: …" banner on top of the place a task is done (heat
 *  check, health check): its title, when it's due, what completes it, and —
 *  once done — "✓ Task done". Same as Mobile's `TaskBanner`. */
export function TaskBanner({
  title,
  when,
  hint,
  extra,
  done = false,
}: {
  title: string
  /** "Oct 15, 2026 · 8:00 AM". */
  when: string
  /** What completes it ("Recording a heat check completes this task."). */
  hint: string
  /** One more line, e.g. "You can record from Nov 1 (Day 18)." */
  extra?: string | null
  done?: boolean
}) {
  const { t } = useLanguage()
  const Icon = done ? CheckCircle2 : ClipboardCheck
  return (
    <div
      data-testid="task-banner"
      className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-emerald-700"
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 flex-shrink-0" />
      <div className="min-w-0 text-sm">
        <p className="font-bold">{t('healthTaskBannerTitle', { title })}</p>
        {done ? (
          <p data-testid="task-banner-done" className="mt-0.5 font-semibold">
            {t('taskDoneBanner')}
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-xs">{t('healthTaskBannerDue', { when })}</p>
            <p className="mt-0.5 text-xs">{hint}</p>
            {extra && (
              <p data-testid="task-banner-extra" className="mt-0.5 text-xs font-semibold text-amber-700">
                {extra}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
