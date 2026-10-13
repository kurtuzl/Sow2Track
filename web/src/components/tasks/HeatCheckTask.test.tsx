// Heat Check tasks on Web: the Create Task form's Heat Check category (only
// sows waiting for their pregnancy check; the sow's caretaker or "Me
// (Owner)"), and "Assign heat check" from the Awaiting Check card.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { CreateTaskModal } from './CreateTaskModal'
import { AssignHeatCheckModal } from '../gestation/AssignHeatCheckModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString, parseISODate, toISODate } from '../../lib/dates'
import { heatCheckSowIneligibility } from '../../lib/heatCheckTasks'
import * as tasksApi from '../../lib/api/tasks'
import * as breedingsApi from '../../lib/api/breedings'
import * as caretakersApi from '../../lib/api/caretakers'
import * as checksApi from '../../lib/api/pregnancyChecks'
import type { Breeding, Caretaker, Sow, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, create: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/pregnancyChecks')>()
  return { ...actual, pregnancyCheckApi: { ...actual.pregnancyCheckApi, overview: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn() } }
})

const en = translations.en
const shift = (date: string, n: number) => {
  const d = parseISODate(date)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}
const TODAY = getTodayString()

const MARIA: Caretaker = {
  id: 'c1', farmId: 'farm-1', ownerId: 'owner-1', email: 'm@farm.com', name: 'Maria Santos', status: 'active',
  leaveRequest: null, invitedAt: null, joinedAt: null, createdAt: null,
}
const sow = (id: string, tagId: string, assignedTo: string | null): Sow => ({
  id, tagId, breed: 'Landrace', weight: '', status: 'Open', notes: '', previousGestationDays: null, archived: false,
  assignedTo, createdAt: '2026-01-01T00:00:00.000Z',
})
const BELLA = sow('s1', 'BELLA', 'c1') // waiting for her check
const CORA = sow('s2', 'CORA', null) // Open
const breeding = (sowId: string, sowNumber: string, bred: string, status: Breeding['pregnancyStatus']): Breeding =>
  ({
    id: `b-${sowId}`, sowId, sowNumber, breed: 'Landrace', breedingDate: bred, gestationDays: 114,
    expectedFarrowingDate: shift(bred, 114), boarId: '', notes: '', pregnancyStatus: status,
    breedingAttempts: [], completed: false, createdAt: '',
  }) as Breeding

const lang = {
  language: 'en' as const,
  setLanguage: vi.fn(async () => {}),
  t: (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  },
}

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.create).mockReset().mockResolvedValue({ id: 't1' } as Task)
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('s1', 'BELLA', shift(TODAY, -15), 'pending')])
  vi.mocked(caretakersApi.caretakerApi.list).mockReset().mockResolvedValue([MARIA])
  vi.mocked(checksApi.pregnancyCheckApi.overview).mockReset().mockResolvedValue({ checks: [], openTasks: [] })
})
afterEach(() => cleanup())

describe('heatCheckSowIneligibility', () => {
  it('only a sow waiting for her check; with a caretaker chosen, only theirs', () => {
    expect(heatCheckSowIneligibility(BELLA, null, 'awaiting')).toBeNull()
    expect(heatCheckSowIneligibility(BELLA, 'c1', 'awaiting')).toBeNull()
    expect(heatCheckSowIneligibility(BELLA, 'c9', 'awaiting')).toBe('sowNotThisCaretaker')
    expect(heatCheckSowIneligibility(CORA, null, 'none')).toBe('heatSowNotWaiting')
    expect(heatCheckSowIneligibility(BELLA, null, 'gestation')).toBe('heatSowNotWaiting')
  })
})

describe('Create Task — Heat Check category', () => {
  const renderCreate = () =>
    render(
      <LanguageContext.Provider value={lang}>
        <CreateTaskModal sows={[BELLA, CORA]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />
      </LanguageContext.Provider>,
    )
  const chooseHeatCheck = () => fireEvent.change(screen.getByLabelText(en.categoryLabel), { target: { value: 'heat-check' } })

  it('sow first (only sows waiting), then "Who will do it?" (her caretaker by default); no title or Assign To needed', async () => {
    renderCreate()
    chooseHeatCheck()
    expect(screen.getByTestId('heat-check-task-help').textContent).toBe(en.heatCheckTaskHelp)
    expect(screen.queryByLabelText(/Assign To/i)).toBeNull()
    expect(await screen.findByTestId('heat-sow-s1')).toBeTruthy()
    expect(screen.queryByTestId('heat-sow-s2')).toBeNull() // CORA isn't waiting
    fireEvent.click(screen.getByTestId('heat-sow-s1'))
    expect(screen.getByTestId('heat-who-caretaker').textContent).toBe('Maria Santos (her caretaker)')
    // Bred 15 days ago: due on Day 18, her window start.
    expect(screen.getByTestId('heat-window-hint').textContent).toMatch(/^1st heat check window: /)
    expect(screen.queryByTestId('heat-due-from-window')).toBeNull() // shown once, under the sow
    // No title box on top: an automatic Task name at the bottom; the Heat Check Time (6:00 AM).
    expect(screen.queryByLabelText(/Task Title/)).toBeNull()
    expect(screen.getByTestId('auto-task-name').textContent).toContain('Task name: Heat check - BELLA')
    // Who does it is told when they'll be reminded, in plain words.
    expect(screen.getByTestId('heat-task-reminder-hint').textContent).toMatch(/Maria Santos gets a reminder before 6:00 AM/)
    expect((screen.getByLabelText(en.timeLabel) as HTMLInputElement).value).toBe('06:00')
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Heat check - BELLA', category: 'heat-check', action: 'heat_check', sowId: 's1',
          assignedTo: 'c1', dueDate: shift(TODAY, 3), dueTime: '06:00',
        }),
      ),
    )
  })

  it('"When?" appears only once a sow is picked; a date outside her window is flagged', async () => {
    renderCreate()
    chooseHeatCheck()
    expect(screen.queryByLabelText(/Due Date/i)).toBeNull()
    expect(screen.queryByTestId('heat-who-caretaker')).toBeNull()
    fireEvent.click(await screen.findByTestId('heat-sow-s1'))
    expect(screen.queryByTestId('heat-outside-window')).toBeNull()
    const [month, day, year] = [shift(TODAY, 30).slice(5, 7), shift(TODAY, 30).slice(8, 10), shift(TODAY, 30).slice(0, 4)]
    fireEvent.change(screen.getByLabelText(/Due Date/i), { target: { value: `${month}/${day}/${year}` } })
    expect(screen.getByTestId('heat-outside-window').textContent).toMatch(/^Outside her check window/)
  })

  it('a sow without a caretaker says it goes to you', async () => {
    render(
      <LanguageContext.Provider value={lang}>
        <CreateTaskModal sows={[{ ...BELLA, assignedTo: null }]} caretakers={[MARIA]} onClose={vi.fn()} onCreated={vi.fn()} />
      </LanguageContext.Provider>,
    )
    chooseHeatCheck()
    expect((await screen.findByTestId('heat-sow-s1')).textContent).toContain(en.heatNoCaretakerYou)
  })

  it('Me (Owner): an unassigned task', async () => {
    renderCreate()
    chooseHeatCheck()
    fireEvent.click(await screen.findByTestId('heat-sow-s1'))
    fireEvent.click(screen.getByTestId('heat-who-me'))
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    await waitFor(() => expect(tasksApi.taskApi.create).toHaveBeenCalledWith(expect.objectContaining({ assignedTo: null })))
  })

  it('a sow that already has a Heat Check task can\'t be picked', async () => {
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValue({
      checks: [],
      openTasks: [{ taskId: 't9', sowId: 's1', assignedTo: 'c1', assigneeName: 'Maria Santos', dueDate: shift(TODAY, 3) }],
    })
    renderCreate()
    chooseHeatCheck()
    await waitFor(() => expect((screen.getByTestId('heat-sow-s1') as HTMLButtonElement).disabled).toBe(true))
    expect(screen.getByTestId('heat-sow-s1').textContent).toMatch(/Already has a task · Maria Santos · due /)
  })

  it('needs a sow', async () => {
    renderCreate()
    chooseHeatCheck()
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    expect(await screen.findByText(en.heatCheckTaskNeedsSow)).toBeTruthy()
    expect(tasksApi.taskApi.create).not.toHaveBeenCalled()
  })
})

describe('Assign heat check (Awaiting Check card)', () => {
  it("offers the sow's caretaker or Me (Owner), due on the next window's first day", async () => {
    const bred = shift(TODAY, -10)
    render(
      <LanguageContext.Provider value={lang}>
        <AssignHeatCheckModal breeding={breeding('s1', 'BELLA', bred, 'pending')} sow={BELLA} checks={[]} onClose={vi.fn()} />
      </LanguageContext.Provider>,
    )
    expect(await screen.findByTestId('assign-heat-caretaker')).toBeTruthy()
    expect(screen.getByTestId('assign-heat-caretaker').textContent).toBe('Maria Santos')
    fireEvent.click(screen.getByTestId('create-heat-check-task'))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ assignedTo: 'c1', dueDate: shift(bred, 18), action: 'heat_check', sowId: 's1' }),
      ),
    )
  })

  it('Me (Owner): an unassigned task (the Owner\'s own)', async () => {
    render(
      <LanguageContext.Provider value={lang}>
        <AssignHeatCheckModal breeding={breeding('s1', 'BELLA', shift(TODAY, -20), 'pending')} sow={BELLA} checks={[]} onClose={vi.fn()} />
      </LanguageContext.Provider>,
    )
    fireEvent.click(await screen.findByTestId('assign-heat-me'))
    fireEvent.click(screen.getByTestId('create-heat-check-task'))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(expect.objectContaining({ assignedTo: null, dueDate: TODAY })),
    )
  })
})
