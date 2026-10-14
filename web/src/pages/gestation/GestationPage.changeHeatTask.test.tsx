// "Who will check her for heat? … [Change]" on an Awaiting card opens that
// task's Edit window — also when the task is a caretaker's (those are not in
// the Owner's own task list).

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { GestationPage } from './GestationPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import type { Breeding, Caretaker, Sow, Task } from '../../lib/types'

const today = getTodayString()
const bred = addDaysToDate(today, -20)

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/users', () => ({ getMyProfile: vi.fn(async () => ({})) }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return {
    ...a,
    breedingApi: {
      ...a.breedingApi,
      list: vi.fn(async () => [
        {
          id: 'b1', sowId: 's1', sowNumber: 'SEP 21', breed: 'Landrace', breedingDate: bred, gestationDays: 114,
          expectedFarrowingDate: addDaysToDate(bred, 114), boarId: '', notes: '', pregnancyStatus: 'pending',
          breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }], completed: false,
        } as Breeding,
      ]),
    },
  }
})
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return {
    ...a,
    sowApi: {
      ...a.sowApi,
      list: vi.fn(async () => [{ id: 's1', tagId: 'SEP 21', breed: 'Landrace', archived: false, assignedTo: 'c1' } as Sow]),
    },
  }
})
vi.mock('../../lib/api/boars', async (o) => {
  const a = await o<typeof import('../../lib/api/boars')>()
  return { ...a, boarApi: { ...a.boarApi, list: vi.fn(async () => []) } }
})
vi.mock('../../lib/api/caretakers', async (o) => {
  const a = await o<typeof import('../../lib/api/caretakers')>()
  return {
    ...a,
    caretakerApi: {
      ...a.caretakerApi,
      list: vi.fn(async () => [{ id: 'c1', name: 'Kurtaker', status: 'active' } as Caretaker]),
    },
  }
})
vi.mock('../../lib/api/tasks', async (o) => {
  const a = await o<typeof import('../../lib/api/tasks')>()
  return {
    ...a,
    taskApi: {
      ...a.taskApi,
      // The Owner's own list leaves caretaker tasks out…
      list: vi.fn(async () => []),
      // …they come from here.
      listCaretakerManagement: vi.fn(async () => [
        {
          id: 't1', title: 'Heat Check - SEP 21', category: 'heat-check', action: 'heat_check', sowId: 's1',
          assignedTo: 'c1', dueDate: today, dueTime: '06:00', completed: false, description: '',
        } as unknown as Task,
      ]),
    },
  }
})
vi.mock('../../lib/api/pregnancyChecks', () => ({
  pregnancyCheckApi: {
    list: vi.fn(async () => []),
    overview: vi.fn(async () => ({
      checks: [],
      openTasks: [{ taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Kurtaker', dueDate: today }],
    })),
    record: vi.fn(),
    remove: vi.fn(),
  },
}))
vi.mock('../../lib/api/vaccinationRecords', async (o) => {
  const a = await o<typeof import('../../lib/api/vaccinationRecords')>()
  return {
    ...a,
    vaccinationRecordApi: { ...a.vaccinationRecordApi, list: vi.fn(async () => []), previousPlans: vi.fn(async () => []) },
  }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}

afterEach(cleanup)

describe('Awaiting card — Change a caretaker\'s heat check task', () => {
  it('opens the Edit window for her caretaker\'s task', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/gestation', state: { view: 'awaiting' } }]}>
        <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
          <GestationPage />
        </LanguageContext.Provider>
      </MemoryRouter>,
    )
    // Her caretaker, and who checks her.
    expect((await screen.findByTestId('caretaker-badge')).textContent).toBe('Caretaker: Kurtaker')
    expect((await screen.findByTestId('heat-open-task')).textContent).toMatch(/^Kurtaker · by /)

    fireEvent.click(screen.getByTestId('change-heat-task'))
    expect(await screen.findByText(en.editHeatTaskTitle)).toBeTruthy()
  })
})
