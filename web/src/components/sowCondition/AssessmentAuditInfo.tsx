import { ClipboardList, RotateCcw } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDateTime } from '../../lib/dates'
import type { TranslationKey } from '../../lib/i18n/translations'
import type { HealthAssessmentHistoryEntry } from '../../lib/types'

const TRAIL_KEYS: Record<HealthAssessmentHistoryEntry['activities'][number]['action'], TranslationKey> = {
  completed: 'trailCompleted',
  updated: 'trailUpdated',
  action_updated: 'trailActionUpdated',
  undone: 'trailUndone',
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="text-right font-medium text-neutral-800">{value}</dd>
    </div>
  )
}

/** Inside an expanded Condition History card: whether this assessment was
 *  undone (it stays listed — history is never erased), the Task it was
 *  performed for (title, assignee, when the task was created vs. when the
 *  assessment actually completed it), and its audit trail. */
export function AssessmentAuditInfo({ entry }: { entry: HealthAssessmentHistoryEntry }) {
  const { t } = useLanguage()
  return (
    <div className="space-y-3">
      {entry.undone && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <RotateCcw className="mt-0.5 size-3.5 flex-shrink-0" />
          <div>
            <p className="font-semibold">
              {t('historyUndoneBy', { name: entry.undoneByName || '—', when: formatDateTime(entry.undoneAt) })}
            </p>
            <p className="mt-0.5 text-amber-700">{t('historyUndoneNote')}</p>
          </div>
        </div>
      )}

      {entry.task && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 text-xs">
          <div className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-800">
            <ClipboardList className="size-3.5" />
            {t('historyTaskLabel')}: {entry.task.title}
          </div>
          <dl className="space-y-1">
            <Row
              label={t('historyAssignedTo')}
              value={entry.task.assignedTo === null ? t('fromTaskOwnRecheck') : entry.task.assignedToName || '—'}
            />
            <Row label={t('historyTaskCreated')} value={formatDateTime(entry.task.createdAt)} />
            <Row label={t('historyCompletedBy')} value={entry.completedByName || '—'} />
            <Row label={t('historyCompleted')} value={formatDateTime(entry.completedAt)} />
          </dl>
        </div>
      )}

      {entry.activities.length > 0 && (
        <div>
          <div className="mb-1.5 text-xs font-semibold text-neutral-700">{t('historyTrailTitle')}</div>
          <ol className="space-y-1 border-l-2 border-neutral-200 pl-3">
            {entry.activities.map((a, i) => (
              <li key={`${a.action}-${a.at}-${i}`} className="text-xs text-neutral-600">
                <span className="font-medium text-neutral-800">{t(TRAIL_KEYS[a.action])}</span>
                {' · '}
                {a.actorName || '—'}
                {' · '}
                {formatDateTime(a.at)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

/** Quiet "From task" line at the bottom of View Assessment — the task this
 *  assessment completed, who it was assigned to and when it was created. Who
 *  did it and when is the assessment itself (the hero), so it isn't repeated. */
export function AssessmentTaskContext({
  entry,
  viewerUid,
}: {
  entry: HealthAssessmentHistoryEntry
  viewerUid?: string | null
}) {
  const { t } = useLanguage()
  if (!entry.task) return null
  const task = entry.task
  // No assignee: the Owner's own task (a recheck they took) — Web is the Owner's.
  const ownTask = task.assignedTo === null
  // Done by someone other than the assignee (e.g. the Owner did it).
  const doneBy =
    !ownTask && task.assignedToUid && entry.submittedBy && entry.submittedBy !== task.assignedToUid
      ? entry.submittedBy === viewerUid
        ? t('youLabel')
        : entry.submittedByName || entry.completedByName
      : null
  return (
    <div
      data-testid="assessment-task-context"
      className="flex items-start gap-2 border-t border-neutral-100 pt-3 text-xs text-neutral-500"
    >
      <ClipboardList className="mt-0.5 size-3.5 flex-shrink-0 text-neutral-400" />
      <div className="min-w-0">
        <p>
          {t('fromTaskLabel')}: <span className="font-medium text-neutral-700">{task.title}</span>
        </p>
        <p className="mt-0.5">
          {ownTask ? (
            <span className="font-medium text-neutral-700">{t('fromTaskOwnRecheck')}</span>
          ) : (
            <>
              {t('historyAssignedTo')} <span className="font-medium text-neutral-700">{task.assignedToName || '—'}</span>
            </>
          )}
          {doneBy && (
            <>
              {' · '}
              <span className="font-medium text-neutral-700">{t('fromTaskDoneInstead', { name: doneBy })}</span>
            </>
          )}
          {' · '}
          {t('taskCreatedShort', { when: formatDateTime(task.createdAt) })}
        </p>
      </div>
    </div>
  )
}
