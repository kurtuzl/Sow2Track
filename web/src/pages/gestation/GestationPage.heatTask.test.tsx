// Opened from a Heat Check task (Tasks → Do heat check): Awaiting Check
// shows ONLY her card, with the green task banner and "← View all sows";
// before her window it says from when; once her task is gone, "✓ Task done".
// The record form carries one task line. Same as Mobile and the Health
// check task flow.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { GestationPage } from './GestationPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString, parseISODate, toISODate } from '../../lib/dates'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as checksApi from '../../lib/api/pregnancyChecks'
import type { Breeding } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return { ...a, sowApi: { ...a.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (o) => {
  const a = await o<typeof import('../../lib/api/boars')>()
  return { ...a, boarApi: { ...a.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', async (o) => {
  const a = await o<typeof import('../../lib/api/pregnancyChecks')>()
  return { ...a, pregnancyCheckApi: { ...a.pregnancyCheckApi, overview: vi.fn() } }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const daysAgo = (n: number) => {
  const d = parseISODate(getTodayString())
  d.setDate(d.getDate() - n)
  return toISODate(d)
}
const pending = (id: string, bredDaysAgo: number): Breeding =>
  ({
    id,
    sowId: `s-${id}`,
    sowNumber: `SOW-${id}`,
    breed: 'Landrace',
    breedingDate: daysAgo(bredDaysAgo),
    gestationDays: 114,
    expectedFarrowingDate: daysAgo(bredDaysAgo - 114),
    boarId: '',
    notes: '',
    pregnancyStatus: 'pending',
    breedingAttempts: [{ date: daysAgo(bredDaysAgo), boarId: '', result: 'pending' }],
    completed: false,
  }) as Breeding

const HEAT_TASK = { id: 't1', sowId: 's-a', title: 'Heat check - SOW-a', dueDate: daysAgo(-3), dueTime: '06:00' }

/** Shows what Tasks was given on the way back. */
function TasksProbe() {
  const state = useLocation().state as { highlightId?: string } | null
  return <p data-testid="tasks-probe">{`tasks:${state?.highlightId}`}</p>
}

function renderFromTask(heatTask: object = HEAT_TASK) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/gestation', state: { view: 'awaiting', heatTask } }]}>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <Routes>
          <Route path="/gestation" element={<GestationPage />} />
          <Route path="/tasks" element={<TasksProbe />} />
        </Routes>
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue([])
  vi.mocked(boarsApi.boarApi.list).mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([pending('a', 5), pending('b', 20)])
})
afterEach(cleanup)

describe('Sows in Gestation — opened from a Heat Check task', () => {
  it('only her card, the task banner (with from when), and View all sows', async () => {
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValue({
      checks: [],
      openTasks: [{ taskId: 't1', sowId: 's-a', assignedTo: null, assigneeName: null, dueDate: daysAgo(-3) }],
    })
    renderFromTask()
    const banner = await screen.findByTestId('task-banner')
    expect(banner.textContent).toContain('Task: Heat check - SOW-a')
    // A clean page, like Health's: her name, no stat cards, no switch.
    expect(screen.getByTestId('heat-task-header').textContent).toContain('Heat check: SOW-a')
    expect(screen.queryByTestId('gestation-stats')).toBeNull()
    expect(screen.queryByTestId('gestation-view-tabs')).toBeNull()
    expect(banner.textContent).toContain(en.heatTaskBannerHint)
    // Day 5: her window opens on Day 18.
    expect(await within(banner).findByTestId('task-banner-extra')).toBeTruthy()
    expect(screen.getByText('SOW-a')).toBeTruthy()
    expect(screen.queryByText('SOW-b')).toBeNull()

    fireEvent.click(screen.getByTestId('heat-task-view-all'))
    expect(screen.getByText('SOW-b')).toBeTruthy()
    expect(screen.queryByTestId('task-banner')).toBeNull()
    // The usual page again.
    expect(screen.getByTestId('gestation-stats')).toBeTruthy()
    expect(screen.getByTestId('gestation-view-tabs')).toBeTruthy()
    // Her card, outlined among all of them.
    await waitFor(() => expect(screen.getByTestId('pending-card-a').getAttribute('data-flash')).toBe('on'))
  })

  it('← Back to Tasks: that task is outlined there', async () => {
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValue({ checks: [], openTasks: [] })
    renderFromTask()
    fireEvent.click(await screen.findByTestId('heat-task-back'))
    expect((await screen.findByTestId('tasks-probe')).textContent).toBe('tasks:t1')
  })

  it('my own heat check (no task): its window on the banner; back outlines its card', async () => {
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValue({ checks: [], openTasks: [] })
    renderFromTask({ id: null, workId: 'heat-a-1', sowId: 's-a', title: '1st heat check · SOW-a', dueDate: daysAgo(-13), dueTo: daysAgo(-19), round: 1 })
    const banner = await screen.findByTestId('task-banner')
    expect(banner.textContent).toContain('1st heat check · SOW-a')
    expect(banner.textContent).toContain(en.heatWorkBannerHint)
    // Not recorded yet: not done.
    expect(screen.queryByTestId('task-banner-done')).toBeNull()
    fireEvent.click(screen.getByTestId('heat-task-back'))
    expect((await screen.findByTestId('tasks-probe')).textContent).toBe('tasks:heat-a-1')
  })

  it('her task is gone (check recorded): "✓ Task done"', async () => {
    vi.mocked(checksApi.pregnancyCheckApi.overview).mockResolvedValue({ checks: [], openTasks: [] })
    renderFromTask()
    expect(await screen.findByTestId('task-banner-done')).toBeTruthy()
  })
})
