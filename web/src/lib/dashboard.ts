import type { TranslationKey } from './i18n/translations'
import type { Breeding, Caretaker, HealthAssessment, Sow, Task, VaccinationRecord } from './types'
import { attemptChecks, checkStatusOf, type PregnancyCheck } from './pregnancyCheck'
import { isHeatCheckTask } from './heatCheckTasks'
import { ownerHeatWork, ownerPlanWork } from './ownerWork'
import { addDaysToDate, daysBetween, PLANNED_WEANING_DAYS, sowLifecycleOf } from './vaccinationTimeline'
import { categoryConfig } from './taskCategories'

// The Owner's Dashboard: what's waiting today and in the next 7 days, across
// Breeding & Farrowing, Tasks, Health Assessment and Vaccination & Care. View
// only — every item opens the page where the work is done. Worked out from
// what the app already loads; the due rules are the same as Tasks and the
// Calendar (ownerWork, heat windows, care plans).

export type Area = 'breeding' | 'tasks' | 'health' | 'care'
export type Tone = 'late' | 'today'

/** Where an item opens: a page, and what it should show there. */
export interface Target {
  path: string
  state?: Record<string, unknown>
}

export interface AttentionItem {
  id: string
  area: Area
  tone: Tone
  /** For sorting: late first, then oldest first. */
  date: string
  /** The sow's number, or the task's title. */
  name: string
  /** Under the name: the sow's ID way + pen, or "Farm task". */
  sub: { key: TranslationKey; values?: Record<string, string | number> } | null
  what: { key: TranslationKey; values?: Record<string, string | number> }
  /** null = you (the Owner). */
  who: string | null
  target: Target
}

export interface DashboardInput {
  today: string
  sows: Sow[]
  breedings: Breeding[]
  checks: PregnancyCheck[]
  ownerTasks: Task[]
  caretakerTasks: Task[]
  caretakers: Caretaker[]
  assessments: HealthAssessment[]
  records: VaccinationRecord[]
}

const toneOf = (date: string, today: string): Tone | null => (date < today ? 'late' : date === today ? 'today' : null)

/** The latest health check of each sow still in a cycle (or nursing). */
function latestChecks(sows: Sow[], breedings: Breeding[], assessments: HealthAssessment[], today: string) {
  const out: HealthAssessment[] = []
  for (const sow of sows) {
    if (sow.archived) continue
    const life = sowLifecycleOf(breedings.filter((b) => b.sowId === sow.id), today)
    if (!life.breeding) continue
    const hers = assessments
      .filter((a) => a.sowId === sow.id && a.breedingId === life.breeding!.id)
      .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate))
    if (hers[0]) out.push(hers[0])
  }
  return out
}

export function attentionItems(input: DashboardInput): AttentionItem[] {
  const { today, sows, breedings, checks, ownerTasks, caretakerTasks, caretakers, assessments, records } = input
  const sowById = new Map(sows.map((s) => [s.id, s]))
  const caretakerName = (id: string | null | undefined) =>
    id ? (caretakers.find((c) => c.id === id)?.name ?? null) : null
  const subOf = (sowId: string | null | undefined): AttentionItem['sub'] => {
    const sow = sowId ? sowById.get(sowId) : undefined
    if (!sow) return null
    return sow.pen?.trim() ? { key: 'dashSubPen', values: { pen: sow.pen.trim() } } : null
  }
  const items: AttentionItem[] = []
  const active = breedings.filter((b) => !b.completed && !sowById.get(b.sowId)?.archived)

  // Breeding & Farrowing: farrowing due / overdue.
  for (const b of active) {
    if (b.pregnancyStatus !== 'confirmed') continue
    const tone = toneOf(b.expectedFarrowingDate, today)
    if (!tone) continue
    items.push({
      id: `farrow-${b.id}`, area: 'breeding', tone, date: b.expectedFarrowingDate,
      name: b.sowNumber, sub: subOf(b.sowId),
      what: tone === 'late'
        ? { key: 'dashFarrowOverdue', values: { day: daysBetween(b.breedingDate, today) } }
        : { key: 'dashFarrowToday' },
      who: caretakerName(b.farrowingCaretakerId),
      target: { path: '/gestation', state: { view: 'gestation' } },
    })
  }
  // Pregnancy decision ready (the heat checks say so).
  for (const b of active) {
    if (b.pregnancyStatus !== 'pending' || b.breedingDate > today) continue
    const status = checkStatusOf(b.breedingDate, attemptChecks(checks, b.id, b.breedingDate), today)
    if (!status.suggestion) continue
    items.push({
      id: `decide-${b.id}`, area: 'breeding', tone: 'today', date: today,
      name: b.sowNumber, sub: subOf(b.sowId),
      what: { key: status.suggestion === 'confirm' ? 'dashDecideConfirm' : 'dashDecideNotPregnant' },
      who: null,
      target: { path: '/gestation', state: { view: 'awaiting' } },
    })
  }
  // Weaning due (planned Day 30), not yet recorded.
  for (const b of breedings) {
    if (!b.completed || !b.farrowingDate || b.weanedOn || sowById.get(b.sowId)?.archived) continue
    const due = addDaysToDate(b.farrowingDate, PLANNED_WEANING_DAYS)
    const tone = toneOf(due, today)
    if (!tone) continue
    // Only her latest litter (bred again since: that cycle is the one now).
    if (breedings.some((o) => o.sowId === b.sowId && o.breedingDate > b.breedingDate)) continue
    items.push({
      id: `wean-${b.id}`, area: 'breeding', tone, date: due,
      name: b.sowNumber, sub: subOf(b.sowId),
      what: { key: 'dashWeaningDue', values: { day: daysBetween(b.farrowingDate, today) } },
      who: null,
      target: { path: '/gestation', state: { view: 'after' } },
    })
  }
  // Heat checks nobody was given (given ones are tasks, below).
  for (const w of ownerHeatWork(active, checks, [...ownerTasks, ...caretakerTasks], today)) {
    if (w.state !== 'overdue' && w.state !== 'due-today') continue
    items.push({
      id: `heat-${w.id}`, area: 'breeding', tone: w.state === 'overdue' ? 'late' : 'today', date: w.date,
      name: w.breeding.sowNumber, sub: subOf(w.breeding.sowId),
      what: { key: w.heat.round === 1 ? 'dashHeatFirst' : 'dashHeatSecond' },
      who: null,
      target: { path: '/gestation', state: { view: 'awaiting' } },
    })
  }
  // Tasks — yours and caretakers' (heat check tasks show as heat checks).
  for (const task of [...ownerTasks, ...caretakerTasks]) {
    if (task.completed) continue
    const tone = toneOf(task.dueDate, today)
    if (!tone) continue
    const sow = task.sowId ? sowById.get(task.sowId) : undefined
    const area: Area = isHeatCheckTask(task) ? 'breeding' : task.category === 'vaccination' ? 'care' : task.category === 'health-monitoring' ? 'health' : 'tasks'
    items.push({
      id: `task-${task.id}`, area, tone, date: task.dueDate,
      name: sow ? sow.tagId : task.title,
      sub: sow ? subOf(sow.id) : { key: 'dashFarmTask' },
      what: sow ? { key: 'dashTaskLine', values: { title: task.title } } : { key: categoryConfig(task.category).labelKey },
      who: caretakerName(task.assignedTo),
      target: { path: '/tasks', state: { openTaskId: task.id } },
    })
  }
  // Vaccination & Care: your own planned care (not given to anyone).
  for (const w of ownerPlanWork(records, sows, breedings, today)) {
    if (!w.writable || (w.state !== 'overdue' && w.state !== 'due-today')) continue
    items.push({
      id: w.id, area: 'care', tone: w.state === 'overdue' ? 'late' : 'today', date: w.date,
      name: w.sow.tagId, sub: subOf(w.sow.id),
      what: { key: 'dashTaskLine', values: { title: w.record.name } },
      who: null,
      target: { path: '/tasks', state: { openPlanId: w.record.id } },
    })
  }
  // Health Assessment: her latest check says high (late) or medium risk.
  for (const a of latestChecks(sows, breedings, assessments, today)) {
    if (a.riskLevel !== 'high' && a.riskLevel !== 'medium') continue
    items.push({
      id: `health-${a.id}`, area: 'health', tone: a.riskLevel === 'high' ? 'late' : 'today', date: a.assessmentDate,
      name: a.sowNumber, sub: subOf(a.sowId),
      what: { key: a.riskLevel === 'high' ? 'dashHealthHigh' : 'dashHealthMedium', values: { date: a.assessmentDate } },
      who: null,
      target: { path: '/sow-condition', state: { sowId: a.sowId } },
    })
  }
  return items.sort((x, y) => (x.tone === y.tone ? x.date.localeCompare(y.date) : x.tone === 'late' ? -1 : 1))
}

export interface WeekDay {
  date: string
  counts: { key: 'farrowing' | 'heat' | 'weaning' | 'care' | 'tasks'; n: number }[]
}

/** The next 7 days (today first): how much of each kind is planned. */
export function nextSevenDays(input: DashboardInput): WeekDay[] {
  const { today, sows, breedings, checks, ownerTasks, caretakerTasks, records } = input
  const archived = new Set(sows.filter((s) => s.archived).map((s) => s.id))
  const active = breedings.filter((b) => !b.completed && !archived.has(b.sowId))
  const allTasks = [...ownerTasks, ...caretakerTasks].filter((t) => !t.completed)
  const heat = ownerHeatWork(active, checks, allTasks, today).filter((w) => w.state !== 'completed')
  const plans = ownerPlanWork(records, sows, breedings, today).filter((w) => w.writable && w.state !== 'completed')
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysToDate(today, i)
    const n = {
      farrowing: active.filter((b) => b.pregnancyStatus === 'confirmed' && b.expectedFarrowingDate === date).length,
      heat:
        heat.filter((w) => w.date === date).length +
        allTasks.filter((t) => isHeatCheckTask(t) && t.dueDate === date).length,
      weaning: breedings.filter(
        (b) => b.completed && b.farrowingDate && !b.weanedOn && !archived.has(b.sowId) &&
          addDaysToDate(b.farrowingDate, PLANNED_WEANING_DAYS) === date,
      ).length,
      care:
        plans.filter((w) => w.date === date).length +
        allTasks.filter((t) => t.category === 'vaccination' && t.dueDate === date).length,
      tasks: allTasks.filter((t) => !isHeatCheckTask(t) && t.category !== 'vaccination' && t.dueDate === date).length,
    }
    return {
      date,
      counts: (['farrowing', 'heat', 'weaning', 'care', 'tasks'] as const)
        .map((key) => ({ key, n: n[key] }))
        .filter((c) => c.n > 0),
    }
  })
}

export type Stage = 'gestation' | 'awaiting' | 'rebreed' | 'after' | 'open'

/** Sows by stage — the same groups as Breeding & Farrowing. */
export function sowsByStage(sows: Sow[], breedings: Breeding[], today: string): Record<Stage, number> {
  const out: Record<Stage, number> = { gestation: 0, awaiting: 0, rebreed: 0, after: 0, open: 0 }
  for (const sow of sows) {
    if (sow.archived) continue
    const hers = breedings.filter((b) => b.sowId === sow.id)
    const active = hers.find((b) => !b.completed)
    if (active) {
      if (active.pregnancyStatus === 'confirmed') out.gestation += 1
      else if (active.pregnancyStatus === 'unsuccessful') out.rebreed += 1
      else out.awaiting += 1
    } else if (sowLifecycleOf(hers, today).status === 'lactating') out.after += 1
    else out.open += 1
  }
  return out
}

export interface CaretakerToday {
  caretaker: Caretaker
  dueToday: number
  doneToday: number
  late: number
  last: { title: string; at: string } | null
}

/** Each active caretaker: due today, done today, late, and their last done task. */
export function caretakersToday(caretakers: Caretaker[], caretakerTasks: Task[], today: string): CaretakerToday[] {
  return caretakers
    .filter((c) => c.status === 'active')
    .map((caretaker) => {
      const theirs = caretakerTasks.filter((t) => t.assignedTo === caretaker.id)
      const done = theirs
        .filter((t) => t.completed && t.completedAt)
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      return {
        caretaker,
        dueToday: theirs.filter((t) => t.dueDate === today).length,
        doneToday: done.filter((t) => (t.completedAt ?? '').slice(0, 10) === today).length,
        late: theirs.filter((t) => !t.completed && t.dueDate < today).length,
        last: done[0] ? { title: done[0].title, at: done[0].completedAt! } : null,
      }
    })
}
