import { FieldNote } from '../ui/FormNotes'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDisplayDate } from '../../lib/dates'
import type { BreedingEditPreview, FarrowingEditPreview } from '../../lib/editConsequences'

/** "3 days earlier" / "1 day later". */
function useMoveText() {
  const { t } = useLanguage()
  return (days: number) => {
    const n = Math.abs(days)
    return t(days < 0 ? (n === 1 ? 'oneDayEarlier' : 'nDaysEarlier') : n === 1 ? 'oneDayLater' : 'nDaysLater', { n })
  }
}

function Lines({ title, lines }: { title?: string; lines: string[] }) {
  return (
    <>
      {title && <p className="font-semibold">{title}</p>}
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </>
  )
}

/** What a corrected breeding date changes: blue (what moves), amber (look). */
export function BreedingEditNotes({ preview }: { preview: BreedingEditPreview | null }) {
  const { t, language } = useLanguage()
  const move = useMoveText()
  if (!preview) return null
  const fmt = (d: string) => formatDisplayDate(d, language)
  const blue = [
    ...(preview.realGestation === null
      ? [t('editEfdMoves', { from: fmt(preview.efdFrom), to: fmt(preview.efdTo), move: move(preview.days) })]
      : [t('editRealGestation', { n: preview.realGestation })]),
    ...(preview.plansMoving > 0 ? [t('editPlansMove', { n: preview.plansMoving, move: move(preview.days) })] : []),
    ...(preview.tasksMoving > 0 ? [t('editTasksMove', { n: preview.tasksMoving })] : []),
    ...(preview.heatTasksMoving > 0 ? [t('editHeatTasksMove', { n: preview.heatTasksMoving })] : []),
    t('editAssessDays'),
    t('editDoneStays'),
  ]
  const amber = [
    ...(preview.pastPlans.length > 0
      ? [t('editPastPlans', { n: preview.pastPlans.length, list: preview.pastPlans.map((p) => `${p.name} → ${fmt(p.date)}`).join(', ') })]
      : []),
    ...(preview.checkDays.length > 0 ? [t('editChecksDays', { list: preview.checkDays.map((d) => t('vaxDayN', { n: d })).join(', ') })] : []),
    ...(preview.otherBefore.length > 0 ? [t('editOtherBefore', { list: preview.otherBefore.join(', ') })] : []),
  ]
  return (
    <>
      <FieldNote tone="tip" testId="edit-breeding-moves">
        <Lines title={t('editIfSave')} lines={blue} />
      </FieldNote>
      {amber.length > 0 && (
        <FieldNote tone="warn" testId="edit-breeding-warns">
          <Lines lines={amber} />
        </FieldNote>
      )}
    </>
  )
}

/** What a corrected farrowing date changes. */
export function FarrowingEditNotes({ preview }: { preview: FarrowingEditPreview | null }) {
  const { t, language } = useLanguage()
  const move = useMoveText()
  if (!preview) return null
  const fmt = (d: string) => formatDisplayDate(d, language)
  const blue = [
    t('editWeaningMoves', { from: fmt(preview.weaningFrom), to: fmt(preview.weaningTo) }),
    ...(preview.plansMoving > 0 ? [t('editLitterPlansMove', { n: preview.plansMoving, move: move(preview.days) })] : []),
    ...(preview.tasksMoving > 0 ? [t('editTasksMove', { n: preview.tasksMoving })] : []),
    t('editDoneStays'),
  ]
  const amber = [
    ...(preview.pastPlans.length > 0
      ? [t('editPastPlans', { n: preview.pastPlans.length, list: preview.pastPlans.map((p) => `${p.name} → ${fmt(p.date)}`).join(', ') })]
      : []),
    ...(preview.doneBefore > 0 ? [t('editDoneBefore', { n: preview.doneBefore })] : []),
    ...(preview.closes ? [t('editCloses')] : []),
  ]
  return (
    <>
      <FieldNote tone="tip" testId="edit-farrowing-moves">
        <Lines title={t('editIfSave')} lines={blue} />
      </FieldNote>
      {amber.length > 0 && (
        <FieldNote tone="warn" testId="edit-farrowing-warns">
          <Lines lines={amber} />
        </FieldNote>
      )}
    </>
  )
}
