// The Owner's Tasks page also lists their own care work that isn't a task:
// a planned vaccine / medication / practice nobody was given, and a heat
// check nobody was given — so everything they have to do is in one place.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TasksPage } from './TasksPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import * as tasksApi from '../../lib/api/tasks'
import * as sowsApi from '../../lib/api/sows'
import * as caretakersApi from '../../lib/api/caretakers'
import * as breedingsApi from '../../lib/api/breedings'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import * as checksApi from '../../lib/api/pregnancyChecks'
import type { Breeding, Sow, Task, VaccinationRecord } from '../../lib/types'
import { pickMenu } from '../../components/ui/menuSelectTesting'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
// The plan's edit window reads the signed-in user.
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: null, profile: null }) }))
vi.mock('../../lib/api/tasks', async (o) => {
  const a = await o<typeof import('../../lib/api/tasks')>()
  return { ...a, taskApi: { ...a.taskApi, list: vi.fn(), listCaretakerManagement: vi.fn(), complete: vi.fn(), create: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return { ...a, sowApi: { ...a.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (o) => {
  const a = await o<typeof import('../../lib/api/caretakers')>()
  return { ...a, caretakerApi: { ...a.caretakerApi, list: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (o) => {
  const a = await o<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...a, vaccinationRecordApi: { ...a.vaccinationRecordApi, list: vi.fn(), complete: vi.fn(), update: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', async (o) => {
  const a = await o<typeof import('../../lib/api/pregnancyChecks')>()
  return { ...a, pregnancyCheckApi: { ...a.pregnancyCheckApi, list: vi.fn() } }
})

const en = translations.en
const today = getTodayString()

const breeding = (id: string, sowId: string, sowNumber: string, bred: string, status: string): Breeding =>
  ({
    id, sowId, sowNumber, breed: 'Landrace', breedingDate: bred, gestationDays: 114,
    expectedFarrowingDate: addDaysToDate(bred, 114), boarId: '', notes: '', pregnancyStatus: status,
    breedingAttempts: [{ date: bred, boarId: '', result: status }], completed: false,
  }) as Breeding

const plan = (id: string, extra: Partial<VaccinationRecord> = {}): VaccinationRecord =>
  ({
    id, farmId: 'f', ownerId: 'o', sowId: 's1', breedingId: 'b1', type: 'sow', name: 'E. coli Vaccine',
    category: 'vaccine', notes: '', timingKey: null, scheduledDate: today, completed: false,
    completedDate: null, completedBy: null, completionNotes: null, isAdHoc: false,
    createdAt: '', updatedAt: '', task: null, ...extra,
  }) as VaccinationRecord

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.list).mockResolvedValue([])
  vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([
    // OCT 3's heat check is a caretaker's task — not mine.
    {
      id: 'ct1', title: 'Heat Check - OCT 3', description: '', category: 'heat-check', action: 'heat_check',
      sowId: 's3', dueDate: today, dueTime: '', completed: false, assignedTo: 'c1',
    } as unknown as Task,
  ])
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
    { id: 's1', tagId: 'AUG 31', breed: 'Landrace', archived: false } as Sow,
    { id: 's2', tagId: 'SEP 22', breed: 'Landrace', archived: false } as Sow,
    { id: 's3', tagId: 'OCT 3', breed: 'Landrace', archived: false } as Sow,
  ])
  vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
    breeding('b1', 's1', 'AUG 31', addDaysToDate(today, -40), 'confirmed'),
    breeding('b2', 's2', 'SEP 22', addDaysToDate(today, -20), 'pending'),
    breeding('b3', 's3', 'OCT 3', addDaysToDate(today, -20), 'pending'),
  ])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
    plan('v1'),
    // Given to a caretaker: their task, not on my page.
    plan('v2', {
      name: 'Iron',
      category: 'medication',
      task: { id: 'tk', assignedTo: 'c1', assigneeName: 'Kurtaker', completed: false, dueDate: today, title: 'Iron' },
    }),
  ])
  vi.mocked(vaxApi.vaccinationRecordApi.complete).mockResolvedValue(plan('v1', { completed: true, completedDate: today }))
  vi.mocked(checksApi.pregnancyCheckApi.list).mockResolvedValue([])
})
afterEach(cleanup)

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/tasks']}>
      <LanguageContext.Provider
        value={{
          language: 'en',
          setLanguage: vi.fn(async () => {}),
          t: (key: TranslationKey, values?: Record<string, string | number>) => {
            const template = en[key] ?? key
            return values ? formatTranslation(template, values) : template
          },
        }}
      >
        <TasksPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

describe('Tasks page — my own care work', () => {
  it('shows my planned vaccine and my heat check, not the caretakers’', async () => {
    renderPage()
    const card = await screen.findByTestId('work-plan-v1')
    expect(within(card).getByText('E. coli Vaccine')).toBeTruthy()
    expect(within(card).getByText(en.vaccineCategory)).toBeTruthy()
    expect(within(card).getByText('AUG 31')).toBeTruthy()
    expect(screen.queryByTestId('work-plan-v2')).toBeNull()

    expect(await screen.findByTestId('work-record-heat-b2')).toBeTruthy()
    expect(screen.queryByTestId('work-record-heat-b3')).toBeNull()

    // Both are due today: counted in the Due Today box.
    expect(screen.getByTestId('task-stat-due-today').textContent).toContain('2')
  })

  it('Mark done completes the plan', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('work-mark-done-v1'))
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.complete).toHaveBeenCalledWith('v1'))
    // "✓ Done" on it for a moment, then it leaves the list.
    await waitFor(() => expect(screen.getByTestId('work-plan-v1').textContent).toContain(en.flashDone))
    await waitFor(() => expect(screen.queryByTestId('work-plan-v1')).toBeNull(), { timeout: 3000 })
  })

  it('Record heat check opens the form for that sow, right here', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('work-record-heat-b2'))
    expect(await screen.findByTestId('heat-check-form')).toBeTruthy()
    expect(screen.getByText(/^SEP 22 · 1st heat check · Day 20/)).toBeTruthy()
  })

  it('a heat check not open yet: Record heat check is there, light grey', async () => {
    renderPage()
    await screen.findByTestId('work-record-heat-b2')
    const later = document.querySelector('[data-testid^="work-record-heat-later-b2-"]') as HTMLButtonElement
    expect(later).toBeTruthy()
    expect(later.disabled).toBe(true)
  })

  it('the category filter keeps only heat checks', async () => {
    renderPage()
    await screen.findByTestId('work-plan-v1')
    pickMenu(screen.getByTestId('task-category-filter'), 'heat-check')
    expect(screen.queryByTestId('work-plan-v1')).toBeNull()
    expect(screen.getByTestId('work-record-heat-b2')).toBeTruthy()
  })
})

describe('Tasks page — ✏️ on my own care work: "Who will do it?"', () => {
  beforeEach(() => {
    // Kurtaker is the farm's caretaker (no sow assignment: he can be given any sow's work).
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'AUG 31', breed: 'Landrace', archived: false, assignedTo: 'c1' } as Sow,
      { id: 's2', tagId: 'SEP 22', breed: 'Landrace', archived: false, assignedTo: 'c1' } as Sow,
      { id: 's3', tagId: 'OCT 3', breed: 'Landrace', archived: false } as Sow,
    ])
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([
      { id: 'c1', name: 'Kurtaker', status: 'active' } as never,
    ])
    vi.mocked(tasksApi.taskApi.create).mockReset().mockResolvedValue({ id: 'new' } as Task)
    vi.mocked(vaxApi.vaccinationRecordApi.update).mockReset().mockResolvedValue(plan('v1'))
  })

  it('heat check: the window is fixed; giving it to a caretaker makes his Heat Check task', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('work-edit-heat-b2-1'))
    expect(await screen.findByTestId('heat-work-edit')).toBeTruthy()
    expect(screen.getByTestId('heat-work-window').textContent).toMatch(/^Check any day: /)
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByTestId('who-c1'))
    fireEvent.click(screen.getByTestId('heat-work-save'))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'heat_check', sowId: 's2', assignedTo: 'c1' }),
      ),
    )
  })

  it('heat check: keeping "Me" saves nothing', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('work-edit-heat-b2-1'))
    fireEvent.click(await screen.findByTestId('heat-work-save'))
    await waitFor(() => expect(screen.queryByTestId('heat-work-edit')).toBeNull())
    expect(tasksApi.taskApi.create).not.toHaveBeenCalled()
  })

  it('vaccine: "Edit E. coli Vaccine" with the sow and Who; the caretaker picked gets a task for this plan', async () => {
    renderPage()
    const card = await screen.findByTestId('work-plan-v1')
    fireEvent.click(within(card).getByTitle(en.edit))
    expect(await screen.findByText('Edit E. coli Vaccine')).toBeTruthy()
    expect(screen.getByTestId('plan-edit-sow').textContent).toBe('AUG 31')
    fireEvent.click(screen.getByTestId('who-c1'))
    fireEvent.click(screen.getByRole('button', { name: en.save }))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'vaccination_record', vaccinationRecordId: 'v1', assignedTo: 'c1' }),
      ),
    )
  })
})

describe('Tasks page — opened from a care reminder (bell)', () => {
  it('rings that plan', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/tasks', state: { openPlanId: 'v1' } }]}>
        <LanguageContext.Provider
          value={{
            language: 'en',
            setLanguage: vi.fn(async () => {}),
            t: (key: TranslationKey, values?: Record<string, string | number>) => {
              const template = en[key] ?? key
              return values ? formatTranslation(template, values) : template
            },
          }}
        >
          <TasksPage />
        </LanguageContext.Provider>
      </MemoryRouter>,
    )
    Element.prototype.scrollIntoView = vi.fn()
    await waitFor(() => expect(screen.getByTestId('work-plan-v1').className).toContain('ring-emerald-400'))
  })
})
