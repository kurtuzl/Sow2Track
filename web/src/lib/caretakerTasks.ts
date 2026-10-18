import { getTodayString } from './dates'
import { taskStatus } from './taskCategories'
import type { Task } from './types'

/** What their card and details both show: open / done / overdue / due
 *  today, and their soonest open task. */
export function summarizeTasks(tasks: Task[]) {
  const today = getTodayString()
  const open = tasks
    .filter((tk) => !tk.completed)
    .sort((a, b) => `${a.dueDate} ${a.dueTime ?? ''}`.localeCompare(`${b.dueDate} ${b.dueTime ?? ''}`))
  const overdue = open.filter((tk) => taskStatus(tk) === 'overdue').length
  const dueToday = open.filter((tk) => tk.dueDate === today && taskStatus(tk) !== 'overdue').length
  return { open, done: tasks.length - open.length, total: tasks.length, overdue, dueToday, next: open[0] ?? null }
}

/** Behind or not: 'late' (anything overdue), 'today' (due today), 'ok'. */
export type CaretakerTone = 'ok' | 'today' | 'late'
export function caretakerTone(overdue: number, dueToday: number): CaretakerTone {
  return overdue > 0 ? 'late' : dueToday > 0 ? 'today' : 'ok'
}
