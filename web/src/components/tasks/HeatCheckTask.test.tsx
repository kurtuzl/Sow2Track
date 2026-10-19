// Heat Check tasks on Web: the Create Task form's Heat Check category (only
// sows waiting for their pregnancy check; the sow's caretaker or "Me
// (Owner)"), and "Assign heat check" from the Awaiting Check card.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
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
  it('only a sow waiting for her check — for any caretaker chosen (no sow assignment)', () => {
    expect(heatCheckSowIneligibility(BELLA, null, 'awaiting')).toBeNull()
    expect(heatCheckSowIneligibility(BELLA, 'c1', 'awaiting')).toBeNull()
    expect(heatCheckSowIneligibility(BELLA, 'c9', 'awaiting')).toBeNull()
    expect(heatCheckSowIneligibility(CORA, null, 'none')).toBe('heatSowNotWaiting')
    expect(heatCheckSowIneligibility(BELLA, null, 'gestation')).toBe('heatSowNotWaiting')
  })
})

describe('Assign heat check (Awaiting Check card)', () => {
  it("one caretaker on the farm: picked for you, due on the next window's first day", async () => {
    const bred = shift(TODAY, -10)
    render(
      <LanguageContext.Provider value={lang}>
        <AssignHeatCheckModal breeding={breeding('s1', 'BELLA', bred, 'pending')} sow={BELLA} checks={[]} onClose={vi.fn()} />
      </LanguageContext.Provider>,
    )
    expect(await screen.findByTestId('assign-heat-caretaker')).toBeTruthy()
    expect(screen.getByTestId('who-c1').getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByTestId('who-me')).toBeNull()
    fireEvent.click(screen.getByTestId('create-heat-check-task'))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ assignedTo: 'c1', dueDate: shift(bred, 18), action: 'heat_check', sowId: 's1' }),
      ),
    )
  })

  it('no caretakers on the farm: nothing to give (no "Me" option)', async () => {
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([])
    render(
      <LanguageContext.Provider value={lang}>
        <AssignHeatCheckModal
          breeding={breeding('s1', 'BELLA', shift(TODAY, -20), 'pending')}
          sow={{ ...BELLA, assignedTo: null }}
          checks={[]}
          onClose={vi.fn()}
        />
      </LanguageContext.Provider>,
    )
    expect(await screen.findByTestId('assign-heat-no-caretaker')).toBeTruthy()
    expect(screen.queryByTestId('assign-heat-me')).toBeNull()
    expect((screen.getByTestId('create-heat-check-task') as HTMLButtonElement).disabled).toBe(true)
  })
})
