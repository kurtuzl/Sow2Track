import { FieldNote } from '../ui/FormNotes'
import { useLanguage } from '../../hooks/useLanguage'
import { formatDisplayDate, formatReadableDate } from '../../lib/dates'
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

type DateRow = { label: string; from: string; to: string; note?: string }

/** Before → after, one row each. Fixed columns and same-width digits:
 *  nothing shifts when the date changes. Same look on every edit form. */
function DatesTable({ rows }: { rows: DateRow[] }) {
  const { t } = useLanguage()
  if (rows.length === 0) return null
  return (
    <table data-testid="edit-dates-table" className="mt-1.5 w-full table-fixed border-collapse text-left tabular-nums">
      <colgroup>
        <col className="w-[38%]" />
        <col className="w-[28%]" />
        <col className="w-[34%]" />
      </colgroup>
      <thead>
        <tr className="text-[11px] uppercase tracking-wide text-blue-600">
          <th className="pb-1 pr-2 font-medium" />
          <th className="pb-1 pr-2 font-medium">{t('editColNow')}</th>
          <th className="pb-1 font-medium">{t('editColNew')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className="border-t border-blue-100 align-top">
            <td className="py-1 pr-2 font-medium">{r.label}</td>
            <td className="py-1 pr-2 text-blue-700/80">{r.from}</td>
            <td className="py-1 font-semibold">
              {r.to}
              {r.note && <span className="block text-xs font-normal text-blue-700/80">{r.note}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** What a corrected breeding date changes: blue (what moves), amber (look). */
export function BreedingEditNotes({ preview }: { preview: BreedingEditPreview | null }) {
  const { t, language } = useLanguage()
  const move = useMoveText()
  if (!preview) return null
  const fmt = (d: string) => formatDisplayDate(d, language)
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  // "Nov 1 – 7" within a month; "Oct 28 – Nov 3" across two.
  const range = (w: { from: string; to: string }) => {
    const [a, b] = [short(w.from), short(w.to)]
    const [am, bm] = [a.split(' ')[0], b.split(' ')[0]]
    return am === bm ? `${a} – ${b.slice(bm.length + 1)}` : `${a} – ${b}`
  }
  // Before → after, one row each: expected farrowing, then her heat checks.
  const rows: { label: string; from: string; to: string; note?: string }[] = [
    ...(preview.realGestation === null
      ? [{ label: t('editRowFarrowing'), from: short(preview.efdFrom), to: short(preview.efdTo), note: move(preview.days) }]
      : []),
    ...(preview.heatWindows
      ? [
          { label: t('heatRowFirst'), from: range(preview.heatWindows.before.first), to: range(preview.heatWindows.after.first) },
          { label: t('heatRowSecond'), from: range(preview.heatWindows.before.second), to: range(preview.heatWindows.after.second) },
        ]
      : []),
  ]
  const blue = [
    ...(preview.realGestation === null ? [] : [t('editRealGestation', { n: preview.realGestation })]),
    ...(preview.plansMoving > 0 ? [t('editPlansMove', { n: preview.plansMoving, move: move(preview.days) })] : []),
    ...(preview.tasksMoving > 0 ? [t('editTasksMove', { n: preview.tasksMoving })] : []),
    ...(preview.heatTasksMoving > 0 ? [t('editHeatTasksMove', { n: preview.heatTasksMoving })] : []),
    ...(preview.hasHealthChecks ? [t('editAssessDays')] : []),
    ...(preview.hasDoneCare ? [t('editDoneStays')] : []),
  ]
  const amber = [
    ...(preview.pastPlans.length > 0
      ? [t('editPastPlans', { n: preview.pastPlans.length, list: preview.pastPlans.map((p) => `${p.name} → ${fmt(p.date)}`).join(', ') })]
      : []),
    ...(preview.checkDays.length > 0 ? [t('editChecksDays', { list: preview.checkDays.map((d) => t('vaxDayN', { n: d })).join(', ') })] : []),
    ...(preview.otherBefore.length > 0 ? [t('editOtherBefore', { list: preview.otherBefore.join(', ') })] : []),
    ...(preview.firstMissedNow ? [t('editFirstCheckMissed', { from: short(preview.firstMissedNow.from), to: short(preview.firstMissedNow.to) })] : []),
    ...preview.checksTooEarly.map((c) => t('editCheckTooEarly', { date: short(c.date), day: c.day })),
    ...(preview.confirmedTooEarlyDay !== null ? [t('editConfirmedTooEarly', { day: preview.confirmedTooEarlyDay })] : []),
  ]
  if (preview.block) {
    return (
      <FieldNote tone="error" testId="edit-breeding-blocked">
        {t(preview.block.kind === 'heat' ? 'editAfterHeatCheck' : 'editAfterHealthCheck', { date: fmt(preview.block.date) })}
      </FieldNote>
    )
  }
  return (
    <>
      <FieldNote tone="tip" testId="edit-breeding-moves">
        <p className="font-semibold">{t('editIfSave')}</p>
        <DatesTable rows={rows} />
        {preview.heatWindows && <p className="mt-1 text-xs text-blue-700/80">{t('editRemindersFollow')}</p>}
        {blue.length > 0 && <Lines lines={blue} />}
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
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')
  const blue = [
    ...(preview.plansMoving > 0 ? [t('editLitterPlansMove', { n: preview.plansMoving, move: move(preview.days) })] : []),
    ...(preview.tasksMoving > 0 ? [t('editTasksMove', { n: preview.tasksMoving })] : []),
    ...(preview.doneCount > 0 ? [t('editDoneLitterStays', { n: preview.doneCount })] : []),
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
        <p className="font-semibold">{t('editIfSave')}</p>
        <DatesTable
          rows={[{ label: t('editRowWeaning'), from: short(preview.weaningFrom), to: short(preview.weaningTo), note: move(preview.days) }]}
        />
        {blue.length > 0 && <Lines lines={blue} />}
      </FieldNote>
      {amber.length > 0 && (
        <FieldNote tone="warn" testId="edit-farrowing-warns">
          <Lines lines={amber} />
        </FieldNote>
      )}
    </>
  )
}
