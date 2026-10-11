import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CalendarCheck, Check, Lock, User } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import { vaccinationRecordApi } from '../../lib/api/vaccinationRecords'
import { formatDate, getTodayString } from '../../lib/dates'
import { planTimingLabel } from '../../lib/vaccinationRecordTasks'
import { CATEGORY_STYLES } from '../sowCondition/vaccination/categoryStyles'
import { sowStageLabelKey } from '../../lib/sowStageLabels'
import type { SowStage } from '../../lib/vaccinationTimeline'
import type { Caretaker, Sow, TaskVaccinationRecordSummary, VaccinationRecord } from '../../lib/types'

interface FieldsProps {
  /** The farm's sows (archived ones are ignored). */
  sows: Sow[]
  /** For the "Assigned to" line. */
  caretakers: Pick<Caretaker, 'id' | 'name'>[]
  /** Caretaker card: only that caretaker's sows. */
  fixedCaretakerId?: string
  /** Opened from a plan: its sow and the plan are fixed. */
  lockedPlan?: VaccinationRecord | null
  /** Each sow's stage, shown next to her name (In Gestation / Lactating). */
  stageOf?: (sowId: string) => SowStage | null
  sowId: string
  /** The ticked plans — each becomes its own task. */
  plans: VaccinationRecord[]
  onSowChange: (sowId: string) => void
  onPlansChange: (plans: VaccinationRecord[]) => void
  error?: string
}

/** The "Vaccination, Medication & Practice" task: pick a sow that has open
 *  planned care, then one or more of her plans (one task per plan). Only sows with plans (and a
 *  caretaker) are offered; the task goes to that sow's caretaker, and its
 *  due date is the plan's date. */
export function VaxPlanTaskFields({
  sows,
  caretakers,
  fixedCaretakerId,
  lockedPlan,
  stageOf,
  sowId,
  plans: selected,
  onSowChange,
  onPlansChange,
  error,
}: FieldsProps) {
  const { t } = useLanguage()
  const [plans, setPlans] = useState<VaccinationRecord[] | null>(null)

  useEffect(() => {
    let alive = true
    vaccinationRecordApi
      .linkable()
      .then((list) => alive && setPlans(list))
      .catch(() => alive && setPlans([]))
    return () => {
      alive = false
    }
  }, [])

  const plansBySow = useMemo(() => {
    const map = new Map<string, VaccinationRecord[]>()
    for (const p of lockedPlan ? [lockedPlan] : (plans ?? [])) {
      map.set(p.sowId, [...(map.get(p.sowId) ?? []), p])
    }
    return map
  }, [plans, lockedPlan])

  // Every sow with planned care is listed (on the Caretaker card: that
  // caretaker's sows). One can be picked only when she has a caretaker and
  // at least one plan with a date; otherwise she's greyed out with why.
  const today = getTodayString()
  const isDated = (p: VaccinationRecord) => Boolean(p.scheduledDate)
  const listed = sows.filter(
    (s) => !s.archived && plansBySow.has(s.id) && (!fixedCaretakerId || s.assignedTo === fixedCaretakerId),
  )
  const whyNot = (s: Sow): string | null =>
    !s.assignedTo
      ? t('vaxTaskSowNoCaretaker')
      : !(plansBySow.get(s.id) ?? []).some(isDated)
        ? t('vaxTaskSowOnlyWaiting')
        : null
  const eligible = listed.filter((s) => whyNot(s) === null)
  const anyWithoutCaretaker = listed.some((s) => !s.assignedTo)
  const sow = sows.find((s) => s.id === sowId)
  const sowPlans = plansBySow.get(sowId) ?? []
  // Plans that can be ticked (waiting ones have no date yet).
  const pickable = lockedPlan ? [] : sowPlans.filter(isDated)
  const isTicked = (p: VaccinationRecord) => selected.some((x) => x.id === p.id)
  const allTicked = pickable.length > 0 && pickable.every(isTicked)
  const toggle = (p: VaccinationRecord) =>
    // Keep them in the list's (date) order.
    onPlansChange(isTicked(p) ? selected.filter((x) => x.id !== p.id) : sowPlans.filter((x) => x.id === p.id || isTicked(x)))
  const caretakerName = caretakers.find((c) => c.id === sow?.assignedTo)?.name ?? null
  const loading = plans === null && !lockedPlan

  return (
    <div data-testid="vax-plan-fields" className="space-y-4">
      {/* Sow */}
      <div>
        <label htmlFor="vax-task-sow" className="mb-1.5 block text-sm font-medium text-neutral-700">
          {t('vaxTaskSowLabel')} <span className="text-red-500">*</span>
        </label>
        {lockedPlan ? (
          <div
            data-testid="vax-task-sow-locked"
            className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-800"
          >
            <Lock className="size-3.5 flex-shrink-0 text-neutral-400" />
            <span className="font-medium">
              {sow?.tagId ?? '—'} · {sow?.breed || '—'}
            </span>
          </div>
        ) : loading ? (
          <p className="text-xs text-neutral-500">{t('vaxTaskPickerLoading')}</p>
        ) : listed.length === 0 ? (
          <p data-testid="vax-task-no-sows" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {t(fixedCaretakerId ? 'vaxTaskNoSowsForCaretaker' : 'vaxTaskNoSows')}
          </p>
        ) : (
          <>
            <select
              id="vax-task-sow"
              value={sowId}
              onChange={(e) => {
                onSowChange(e.target.value)
                onPlansChange([])
              }}
              className="block w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">{t('vaxTaskSelectSow')}</option>
              {listed.map((s) => {
                const reason = whyNot(s)
                const stage = stageOf?.(s.id)
                return (
                  <option key={s.id} value={s.id} disabled={reason !== null}>
                    {s.tagId} · {s.breed || '—'} — {stage ? `${t(sowStageLabelKey(stage))} · ` : ''}
                    {reason ?? t('vaxTaskPlansCount', { n: (plansBySow.get(s.id) ?? []).filter(isDated).length })}
                  </option>
                )
              })}
            </select>
            {eligible.length === 0 ? (
              <p data-testid="vax-task-none-ready" className="mt-1.5 text-xs text-amber-700">
                {t('vaxTaskNoneReady')}
              </p>
            ) : (
              anyWithoutCaretaker && (
                <p data-testid="vax-task-caretaker-hint" className="mt-1.5 text-xs text-neutral-500">
                  {t('vaxTaskNoCaretakerHint')}
                </p>
              )
            )}
          </>
        )}
      </div>

      {/* Assigned to — always the sow's own caretaker (locked, like Sow). */}
      {sow?.assignedTo && (
        <div data-testid="vax-task-assignee">
          <span className="mb-1.5 block text-sm font-medium text-neutral-700">{t('vaxTaskAssignedToLabel')}</span>
          <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-800">
            <Lock className="size-3.5 flex-shrink-0 text-neutral-400" />
            <User className="size-3.5 flex-shrink-0 text-teal-700" />
            <span className="font-medium">{caretakerName ?? t('caretakerRoleWord')}</span>
          </div>
          <p className="mt-1 text-xs text-neutral-500">{t('vaxTaskAssignedToHint', { sow: sow.tagId })}</p>
        </div>
      )}

      {/* Plan */}
      {sow && sowPlans.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
              <CalendarCheck className="size-4" />
              {t('vaxTaskPickerLabel')} <span className="text-red-500">*</span>
            </p>
            {pickable.length > 1 && (
              <button
                type="button"
                data-testid="vax-plan-select-all"
                onClick={() => onPlansChange(allTicked ? [] : pickable)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                {t(allTicked ? 'vaxTaskClearAll' : 'vaxTaskSelectAll')}
              </button>
            )}
          </div>
          <p className="mb-2 mt-0.5 text-xs leading-relaxed text-emerald-700">
            {t(lockedPlan ? 'vaxTaskPickerHelp' : 'vaxTaskPickerHelpMulti')}
          </p>
          <div role="group" aria-label={t('vaxTaskPickerLabel')} className="space-y-1.5">
            {sowPlans.map((p) => {
              const Icon = CATEGORY_STYLES[p.category].Icon
              // Waits for farrowing: no date yet, so no task yet.
              const waiting = !p.scheduledDate
              const overdue = Boolean(p.scheduledDate && p.scheduledDate < today)
              return (
                <PlanOption
                  key={p.id}
                  testId={`vax-plan-option-${p.id}`}
                  selected={isTicked(p)}
                  disabled={Boolean(lockedPlan) || waiting}
                  muted={waiting}
                  onClick={() => toggle(p)}
                  icon={<Icon className="size-4 flex-shrink-0 text-neutral-400" />}
                  title={p.name}
                  detail={[
                    p.type === 'piglet' ? t('vaxPigletViewLabel') : null,
                    planTimingLabel(p),
                    waiting ? t('vaxTaskAfterFarrowing') : formatDate(p.scheduledDate),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  tag={overdue ? t('vaxTaskOverdueTag') : null}
                />
              )
            })}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

function PlanOption({
  testId,
  selected,
  disabled,
  muted,
  onClick,
  icon,
  title,
  detail,
  tag,
}: {
  testId: string
  selected: boolean
  disabled?: boolean
  /** Can't be picked yet (waits for farrowing): shown greyed. */
  muted?: boolean
  onClick: () => void
  icon?: ReactNode
  title: string
  detail?: string
  /** e.g. "Overdue". */
  tag?: string | null
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-default ${
        selected
          ? 'border-emerald-500 bg-white ring-1 ring-emerald-500'
          : muted
            ? 'border-dashed border-neutral-200 bg-neutral-50 opacity-70'
            : 'border-neutral-200 bg-white hover:border-neutral-300'
      }`}
    >
      <span
        className={`flex size-4 flex-shrink-0 items-center justify-center rounded border ${
          selected ? 'border-emerald-600 bg-emerald-600' : 'border-neutral-300'
        }`}
      >
        {selected && <Check className="size-2.5 text-white" />}
      </span>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-neutral-900">{title}</span>
        {detail && <span className="block truncate text-xs text-neutral-500">{detail}</span>}
      </span>
      {tag && (
        <span className="flex-shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-600">
          {tag}
        </span>
      )}
    </button>
  )
}

/** The due date of a plan's task — fixed to the plan's date, shown read-only
 *  (before a plan is picked: "set by the plan"). */
export function PlanDueDate({
  date,
  label,
  count = 1,
}: {
  date: string | null
  label: string
  /** How many plans are ticked: more than one → each task has its own date. */
  count?: number
}) {
  const { t } = useLanguage()
  return (
    <div data-testid="vax-plan-due-date">
      <span className="mb-1.5 block text-sm font-medium text-neutral-700">{label}</span>
      <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-800">
        <Lock className="size-3.5 flex-shrink-0 text-neutral-400" />
        {count > 1 ? (
          <span className="font-medium">{t('vaxTaskEachOwnDate', { n: count })}</span>
        ) : (
          <span className={date ? 'font-medium' : 'text-neutral-400'}>{date ? formatDate(date) : t('vaxTaskPickPlanFirst')}</span>
        )}
      </div>
      <p className="mt-1 text-xs text-neutral-500">{t('vaxTaskDueFollowsPlan')}</p>
    </div>
  )
}

/** "💉 Vaccine · Mycoplasma Vaccine" — on a task made for a plan. */
export function VaxPlanTaskChip({ plan }: { plan: TaskVaccinationRecordSummary }) {
  const { t } = useLanguage()
  const style = CATEGORY_STYLES[plan.category]
  return (
    <span
      data-testid="vax-plan-task-chip"
      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700"
    >
      <style.Icon className="size-3" />
      {t(style.labelKey)} · {plan.name}
    </span>
  )
}
