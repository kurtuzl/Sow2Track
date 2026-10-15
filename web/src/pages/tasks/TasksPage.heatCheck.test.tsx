// Tasks page → a Heat Check task → "Do heat check" opens the record form for
// THAT sow right here (her name on it) — not the whole Awaiting list.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { TasksPage } from './TasksPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import * as tasksApi from '../../lib/api/tasks'
import * as sowsApi from '../../lib/api/sows'
import * as caretakersApi from '../../lib/api/caretakers'
import * as breedingsApi from '../../lib/api/breedings'
import type { Breeding, Sow, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (o) => {
  const a = await o<typeof import('../../lib/api/tasks')>()
  return { ...a, taskApi: { ...a.taskApi, list: vi.fn(), listCaretakerManagement: vi.fn(), complete: vi.fn() } }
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

const en = translations.en
const today = getTodayString()
const bred = addDaysToDate(today, -20)

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
    {
      id: 't1', title: 'Heat Check - SEP 22', description: '', category: 'heat-check', action: 'heat_check',
      sowId: 's1', dueDate: today, dueTime: '06:00', completed: false, completedAt: null,
      createdAt: '2026-10-01T00:00:00.000Z', assignedTo: null,
    } as unknown as Task,
  ])
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ id: 's1', tagId: 'SEP 22', breed: 'Landrace', archived: false } as Sow])
  vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
    {
      id: 'b1', sowId: 's1', sowNumber: 'SEP 22', breed: 'Landrace', breedingDate: bred, gestationDays: 114,
      expectedFarrowingDate: addDaysToDate(bred, 114), boarId: '', notes: '', pregnancyStatus: 'pending',
      breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }], completed: false,
    } as Breeding,
  ])
})
afterEach(cleanup)

/** Shows where the page went and what it carried. */
function GestationProbe() {
  const state = useLocation().state as { view?: string; heatTask?: { id: string; sowId: string } } | null
  return <p data-testid="probe">{`${state?.view}:${state?.heatTask?.id}:${state?.heatTask?.sowId}`}</p>
}

describe('Tasks page — Do heat check', () => {
  it('opens Awaiting Check for that sow with the task (same flow as a health check task)', async () => {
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
          <Routes>
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/gestation" element={<GestationProbe />} />
          </Routes>
        </LanguageContext.Provider>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByTestId('task-do-heat-check-t1'))
    expect((await screen.findByTestId('probe')).textContent).toBe('awaiting:t1:s1')
  })
})
