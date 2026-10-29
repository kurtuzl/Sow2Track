import { CalendarDays, CheckCircle2, Circle, ClipboardCheck, Edit, Trash2, User } from 'lucide-react'
import { daysFromToday, formatDate, formatReadableDate, getTodayString } from '../../lib/dates'
import { useContext } from 'react'
import { AuthContext } from '../../context/auth-context'
import { useLanguage } from '../../hooks/useLanguage'
import type { OwnerWork, WorkState } from '../../lib/ownerWork'
import { isLockedPlan, isWeaningPlan } from '../../lib/vaccinationTimeline'
import { heatTaskTitle } from '../../lib/heatCheckTasks'
import { CardFooter, FooterButton, FooterLink, KindChip, SowTag, StatusPill } from './TaskCardParts'

/** Card colours per state — the same as a task card's. */
const STATE_CARD: Record<WorkState, string> = {
  overdue: 'border-red-200 bg-red-50/30 hover:shadow-md',
  'due-today': 'border-amber-200 bg-amber-50/30 hover:shadow-md',
  upcoming: 'border-neutral-200 bg-white hover:shadow-md',
  completed: 'border-emerald-100 bg-emerald-50/30',
  ended: 'border-neutral-200 bg-neutral-50 hover:shadow-md',
}

interface Props {
  work: OwnerWork
  busy: boolean
  /** Opened from its reminder (bell): briefly ringed. */
  highlighted?: boolean
  /** A plan: Mark done / Undo. */
  onTogglePlan: () => void
  onEditPlan: () => void
  onDeletePlan: () => void
  /** A heat check: record it for her, right here. */
  onRecordHeat: () => void
  /** A heat check: ✏️ — who will do it. */
  onEditHeat?: () => void
  /** The link at the bottom: a heat check → its page (only her card, the
   *  banner); a plan → her Vaccination & Care page with it outlined. */
  onOpen?: () => void
  /** A plan from a cycle that ended: record it as done (asks the day). */
  onRecordDone?: () => void
}

const iconButton = 'rounded-full p-2 text-neutral-400 transition-colors'

/** One of the Owner's own care items on the Tasks page — a planned vaccine /
 *  medication / practice, or a heat check — laid out like a task card:
 *  title + status, kind + sow, when, a note, then one button and a link. */
export function OwnerWorkCard({ work, busy, highlighted = false, onTogglePlan, onEditPlan, onDeletePlan, onRecordHeat, onEditHeat, onOpen, onRecordDone }: Props) {
  const { t, language } = useLanguage()
  // Who's looking — their own completions say "you". (Optional: works without an AuthProvider.)
  const myUid = useContext(AuthContext)?.user?.uid ?? null
  const card = highlighted ? 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-400 ring-offset-2' : STATE_CARD[work.state]
  const done = work.state === 'completed'
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')

  const shell = (parts: {
    circle: React.ReactNode
    title: string
    below?: React.ReactNode
    chips: React.ReactNode
    when: React.ReactNode
    note?: React.ReactNode
    actions?: React.ReactNode
    footer?: React.ReactNode
  }) => (
    <div
      id={`work-${work.id}`}
      data-testid={`work-${work.id}`}
      data-status={work.state}
      className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition-all ${card}`}
    >
      <div className="flex items-start gap-3">
        {parts.circle}
        <div className="min-w-0 flex-1">
          <h3 className={`font-medium ${done ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}>{parts.title}</h3>
          {parts.below}
          <div className="mt-2 flex flex-wrap items-center gap-2">{parts.chips}</div>
          <div className="mt-2">{parts.when}</div>
          {parts.note}
        </div>
        <div className="flex flex-shrink-0 items-start gap-1">
          <StatusPill status={work.state} />
          {parts.actions}
        </div>
      </div>
      {parts.footer && <div className="mt-auto pl-9">{parts.footer}</div>}
    </div>
  )

  const circleIcon = done ? (
    <CheckCircle2 className="size-6 text-emerald-600" />
  ) : (
    <Circle className="size-6 text-neutral-300 hover:text-emerald-600" />
  )

  if (work.kind === 'plan') {
    const { record, sow } = work
    const days = daysFromToday(work.date)
    const dateText =
      !done && days === 0
        ? t('dueDateToday')
        : !done && days === 1
          ? t('dueDateTomorrow')
          : formatReadableDate(work.date, language)
    const relative = done
      ? null
      : days < 0 && days >= -30
        ? t(days === -1 ? 'dueDaysAgoOne' : 'dueDaysAgoMany', { n: -days })
        : days > 1 && days <= 30
          ? t('dueInDaysMany', { n: days })
          : null
    const canToggle = work.writable && !busy && (done || !work.notBefore)
    return shell({
      circle: (
        <button
          type="button"
          aria-label={done ? t('undoCompletion') : t('markDone')}
          onClick={onTogglePlan}
          disabled={!canToggle}
          className="mt-1 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {circleIcon}
        </button>
      ),
      title: record.name,
      below: done && (record.completedBy || record.completedDate) && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
          <User className="size-3" />
          <span>
            {/* Done by the person looking at it: "Completed by you on …". */}
            {record.completedByUid && record.completedByUid === myUid
              ? t('completedByYouOnDate', { date: formatDate(record.completedDate) })
              : record.completedBy
              ? t('completedByNameOnDate', { name: record.completedBy, date: formatDate(record.completedDate) })
              : t('completedOnDateLabel', { date: formatDate(record.completedDate) })}
          </span>
        </div>
      ),
      chips: (
        <>
          <KindChip category={record.category} />
          <SowTag label={record.type === 'piglet' ? `${sow.tagId} · ${t('vaxPigletViewLabel')}` : sow.tagId} />
        </>
      ),
      when: (
        <span data-testid="work-due-line" className="inline-flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5 flex-shrink-0" aria-hidden="true" />
            {dateText}
          </span>
          {relative && <span className="opacity-80">({relative})</span>}
        </span>
      ),
      note: !done && work.writable && work.notBefore && (
        <p data-testid={`work-not-before-${record.id}`} className="mt-1.5 text-xs text-neutral-500">
          {t('vaxCompletableFromLabel', { date: formatDate(work.notBefore) })}
        </p>
      ),
      // Planned automatically (pen cleaning / pen move / Weaning): never
      // edited or deleted.
      actions: !done && work.writable && !isLockedPlan(record) && (
        <>
          <button type="button" onClick={onEditPlan} title={t('edit')} className={`${iconButton} hover:bg-emerald-50 hover:text-emerald-600`}>
            <Edit className="size-4" />
          </button>
          <button type="button" onClick={onDeletePlan} title={t('delete')} className={`${iconButton} hover:bg-red-50 hover:text-red-600`}>
            <Trash2 className="size-4" />
          </button>
        </>
      ),
      footer: (
        <CardFooter
          action={
            work.state === 'ended' && onRecordDone ? (
              <FooterButton
                testId={`work-record-done-${record.id}`}
                onClick={onRecordDone}
                disabled={busy}
                icon={<CheckCircle2 className="size-3.5" />}
              >
                {t('vaxRecordAsDone')}
              </FooterButton>
            ) : !done && work.writable ? (
              <FooterButton
                testId={`work-mark-done-${record.id}`}
                onClick={onTogglePlan}
                disabled={!canToggle}
                icon={<CheckCircle2 className="size-3.5" />}
              >
                {/* Her Weaning: recorded in its window. */}
                {t(isWeaningPlan(record) ? 'recordWeaningButton' : 'markDone')}
              </FooterButton>
            ) : undefined
          }
          link={
            onOpen && (
              <FooterLink testId={`work-open-${work.id}`} onClick={onOpen}>
                {t('openInVaxCare')}
              </FooterLink>
            )
          }
        />
      ),
    })
  }

  // A heat check window.
  const { heat } = work
  const canRecord = heat.state === 'due' || heat.state === 'missed'
  const range = t('workCheckAnyDay', { from: short(heat.from), to: short(heat.to) })
  return shell({
    circle: (
      <button
        type="button"
        aria-label={t('recordHeatCheck')}
        onClick={onRecordHeat}
        disabled={!canRecord || busy}
        className="mt-1 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {circleIcon}
      </button>
    ),
    // Named like a heat check task: "2nd heat check - Bella".
    title: heatTaskTitle(t, heat.sowNumber, heat.round),
    below: done && heat.doneKey && <p className="mt-1 text-sm text-neutral-600">{t(heat.doneKey, { day: heat.doneDay ?? 0 })}</p>,
    chips: (
      <>
        <KindChip category="heat-check" />
        <SowTag label={heat.sowNumber} />
      </>
    ),
    when: (
      <span data-testid="work-due-line" className="inline-flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500">
        <span className="inline-flex items-center gap-1">
          <CalendarDays className="size-3.5 flex-shrink-0" aria-hidden="true" />
          {done ? formatReadableDate(heat.date, language) : range}
        </span>
        {heat.state === 'missed' && <span>· {t('heatRowMissed')}</span>}
        {heat.state === 'due' && heat.to === getTodayString() && <span>· {t('workLastDayToday')}</span>}
      </span>
    ),
    note: !done && !canRecord && (
      <p className="mt-1.5 text-xs text-neutral-500">{t('heatCalRecordFrom', { date: short(heat.from) })}</p>
    ),
    // ✏️ only — a heat check goes away by itself once recorded.
    actions: !done && onEditHeat && (
      <button
        type="button"
        onClick={onEditHeat}
        title={t('edit')}
        data-testid={`work-edit-heat-${heat.breedingId}-${heat.round}`}
        className={`${iconButton} hover:bg-emerald-50 hover:text-emerald-600`}
      >
        <Edit className="size-4" />
      </button>
    ),
    // One button (record it here — light grey until her window opens, like
    // Mark Done before its day) and one link (her card on Sows in Gestation).
    // Not a plain "Mark Done": recording asks whether she's in heat.
    footer: !done && (
      <CardFooter
        action={
          <FooterButton
            testId={
              canRecord
                ? `work-record-heat-${heat.breedingId}`
                : `work-record-heat-later-${heat.breedingId}-${heat.round}`
            }
            onClick={onRecordHeat}
            disabled={busy || !canRecord}
            icon={<ClipboardCheck className="size-3.5" />}
          >
            {t('recordHeatCheck')}
          </FooterButton>
        }
        link={
          onOpen && (
            <FooterLink testId={`work-open-${work.id}`} onClick={onOpen}>
              {t('openInGestation')}
            </FooterLink>
          )
        }
      />
    ),
  })
}
