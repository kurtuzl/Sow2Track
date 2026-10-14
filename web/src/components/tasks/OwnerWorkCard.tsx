import { CalendarDays, CheckCircle2, Circle, ClipboardCheck, Edit, Trash2, User } from 'lucide-react'
import { categoryConfig } from '../../lib/taskCategories'
import { daysFromToday, formatDate, formatReadableDate, getTodayString } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { OwnerWork, WorkState } from '../../lib/ownerWork'

/** Card + due-line colours per state — the same as a task card's. */
const STATE_STYLES: Record<WorkState, { card: string; due: string }> = {
  overdue: { card: 'border-red-200 bg-red-50/30 hover:shadow-md', due: 'font-medium text-red-600' },
  'due-today': { card: 'border-amber-200 bg-amber-50/30 hover:shadow-md', due: 'font-medium text-amber-600' },
  upcoming: { card: 'border-neutral-200 bg-white hover:shadow-md', due: 'text-neutral-500' },
  completed: { card: 'border-emerald-100 bg-emerald-50/30', due: 'text-neutral-500' },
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
}

/** One of the Owner's own care items on the Tasks page — a planned vaccine /
 *  medication / practice, or a heat check — looking like a task card. */
export function OwnerWorkCard({ work, busy, highlighted = false, onTogglePlan, onEditPlan, onDeletePlan, onRecordHeat, onEditHeat }: Props) {
  const { t, language } = useLanguage()
  const base = STATE_STYLES[work.state]
  const style = highlighted
    ? { ...base, card: 'border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-400 ring-offset-2' }
    : base
  const done = work.state === 'completed'
  const short = (d: string) => formatReadableDate(d, language).replace(/,? \d{4}$/, '')

  if (work.kind === 'plan') {
    const { record, sow } = work
    const cfg = categoryConfig(record.category)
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
    return (
      <div
        id={`work-${work.id}`}
        data-testid={`work-${work.id}`}
        data-status={work.state}
        className={`rounded-2xl border bg-white p-4 shadow-sm transition-all ${style.card}`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            aria-label={done ? t('undoCompletion') : t('markDone')}
            onClick={onTogglePlan}
            disabled={!canToggle}
            className="mt-1 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {done ? (
              <CheckCircle2 className="size-6 text-emerald-600" />
            ) : (
              <Circle className="size-6 text-neutral-300 hover:text-emerald-600" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <h3 className={`font-medium ${done ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}>
              {record.name}
            </h3>
            {done && (record.completedBy || record.completedDate) && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
                <User className="size-3" />
                <span>
                  {record.completedBy
                    ? t('completedByNameOnDate', { name: record.completedBy, date: formatDate(record.completedDate) })
                    : t('completedOnDateLabel', { date: formatDate(record.completedDate) })}
                </span>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${cfg.badgeClass}`}>
                <cfg.Icon className="size-3" aria-hidden="true" />
                {t(cfg.labelKey)}
              </span>
              <span className="rounded-full border border-pink-300 bg-pink-50 px-2 py-1 text-xs text-pink-500">
                {record.type === 'piglet' ? `${sow.tagId} · ${t('vaxPigletViewLabel')}` : sow.tagId}
              </span>
              <span data-testid="work-due-line" className={`inline-flex flex-wrap items-center gap-x-1.5 text-xs ${style.due}`}>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5 flex-shrink-0" aria-hidden="true" />
                  {dateText}
                </span>
                {relative && <span className="opacity-80">({relative})</span>}
              </span>
            </div>
            {!done && work.writable && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid={`work-mark-done-${record.id}`}
                  onClick={onTogglePlan}
                  disabled={!canToggle}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="size-3.5" />
                  {t('markDone')}
                </button>
                {work.notBefore && (
                  <span data-testid={`work-not-before-${record.id}`} className="text-xs text-neutral-500">
                    {t('vaxCompletableFromLabel', { date: formatDate(work.notBefore) })}
                  </span>
                )}
              </div>
            )}
          </div>
          {!done && work.writable && (
            <div className="flex flex-shrink-0 gap-1">
              <button
                type="button"
                onClick={onEditPlan}
                title={t('edit')}
                className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
              >
                <Edit className="size-4" />
              </button>
              <button
                type="button"
                onClick={onDeletePlan}
                title={t('delete')}
                className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  // A heat check window.
  const { heat } = work
  const cfg = categoryConfig('heat-check')
  const canRecord = heat.state === 'due' || heat.state === 'missed'
  const range = t('workCheckAnyDay', { from: short(heat.from), to: short(heat.to) })
  return (
    <div
      id={`work-${work.id}`}
      data-testid={`work-${work.id}`}
      data-status={work.state}
      className={`rounded-2xl border bg-white p-4 shadow-sm transition-all ${style.card}`}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          aria-label={t('recordHeatCheck')}
          onClick={onRecordHeat}
          disabled={!canRecord || busy}
          className="mt-1 flex-shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {done ? (
            <CheckCircle2 className="size-6 text-emerald-600" />
          ) : (
            <Circle className="size-6 text-neutral-300 hover:text-emerald-600" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <h3 className={`font-medium ${done ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}>
            {t(heat.round === 1 ? 'heatRowFirst' : 'heatRowSecond')}
          </h3>
          {done && heat.doneKey && (
            <p className="mt-1 text-sm text-neutral-600">{t(heat.doneKey, { day: heat.doneDay ?? 0 })}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${cfg.badgeClass}`}>
              <cfg.Icon className="size-3" aria-hidden="true" />
              {t(cfg.labelKey)}
            </span>
            <span className="rounded-full border border-pink-300 bg-pink-50 px-2 py-1 text-xs text-pink-500">
              {heat.sowNumber}
            </span>
            <span data-testid="work-due-line" className={`inline-flex flex-wrap items-center gap-x-1.5 text-xs ${style.due}`}>
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-3.5 flex-shrink-0" aria-hidden="true" />
                {done ? formatReadableDate(heat.date, language) : range}
              </span>
              {heat.state === 'missed' && <span>· {t('heatRowMissed')}</span>}
              {heat.state === 'due' && heat.to === getTodayString() && <span>· {t('workLastDayToday')}</span>}
            </span>
          </div>
          {!done && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {canRecord ? (
                <button
                  type="button"
                  data-testid={`work-record-heat-${heat.breedingId}`}
                  onClick={onRecordHeat}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <ClipboardCheck className="size-3.5" />
                  {t('recordHeatCheck')}
                </button>
              ) : (
                <span className="text-xs text-neutral-500">{t('heatCalRecordFrom', { date: short(heat.from) })}</span>
              )}
            </div>
          )}
        </div>
        {/* ✏️ only — a heat check goes away by itself once recorded. */}
        {!done && onEditHeat && (
          <div className="flex flex-shrink-0 gap-1">
            <button
              type="button"
              onClick={onEditHeat}
              title={t('edit')}
              data-testid={`work-edit-heat-${heat.breedingId}-${heat.round}`}
              className="rounded-full p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
            >
              <Edit className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
