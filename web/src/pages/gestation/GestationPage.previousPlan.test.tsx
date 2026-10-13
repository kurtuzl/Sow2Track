// "Use last cycle's plan": after confirming a pregnancy, what the Owner
// planned for her last farrowing is offered right away (all ticked, one tap);
// skipped, it stays on her card as a button until used.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { GestationPage } from './GestationPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import type { Breeding, PreviousPlan } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn(), confirm: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/boars')>()
  return { ...actual, boarApi: { ...actual.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', () => ({
  pregnancyCheckApi: { list: vi.fn(async () => []), overview: vi.fn(async () => ({ checks: [], openTasks: [] })), record: vi.fn(), remove: vi.fn() },
}))
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return {
    ...actual,
    vaccinationRecordApi: {
      ...actual.vaccinationRecordApi,
      list: vi.fn(async () => []),
      previousPlans: vi.fn(),
      applyPreviousPlan: vi.fn(),
    },
  }
})

const en = translations.en
const today = getTodayString()
const EFD = addDaysToDate(today, 89)

const breeding = (status: Breeding['pregnancyStatus']): Breeding =>
  ({
    id: 'b2',
    sowId: 's1',
    sowNumber: 'AUG 31',
    breed: 'Landrace',
    breedingDate: addDaysToDate(today, -25),
    gestationDays: 114,
    expectedFarrowingDate: EFD,
    boarId: 'bo1',
    notes: '',
    pregnancyStatus: status,
    breedingAttempts: [],
    completed: false,
    createdAt: '',
  }) as Breeding

const PLAN: PreviousPlan = {
  breedingId: 'b2',
  sowId: 's1',
  previousFarrowingDate: '2026-05-01',
  items: [
    { type: 'sow', name: 'E. coli Vaccine', category: 'vaccine', notes: '', timingKey: '2w-bf', scheduledDate: addDaysToDate(EFD, -14) },
    { type: 'sow', name: 'Antibiotic Injection', category: 'medication', notes: '', timingKey: 'farrowing', scheduledDate: null },
    { type: 'piglet', name: 'Iron Injection', category: 'medication', notes: '', timingKey: 'd3', scheduledDate: null },
  ],
}

function renderPage() {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <GestationPage />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(boarsApi.boarApi.list).mockReset().mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.applyPreviousPlan).mockReset().mockResolvedValue({ records: [], skipped: 0 })
})
afterEach(cleanup)

describe("GestationPage — Use last cycle's plan", () => {
  it('confirming a pregnancy offers her last plan right away, grouped and all ticked', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('pending')])
    vi.mocked(breedingsApi.breedingApi.confirm).mockReset().mockResolvedValue(breeding('confirmed'))
    // Nothing offered before she's confirmed; the server offers it after.
    vi.mocked(vaxApi.vaccinationRecordApi.previousPlans).mockReset().mockResolvedValueOnce([]).mockResolvedValue([PLAN])

    renderPage()
    fireEvent.click(await screen.findByTestId('gestation-tab-awaiting'))
    fireEvent.click(within(screen.getByTestId('awaiting-section')).getByRole('button', { name: en.confirmPregnant }))
    fireEvent.click(await screen.findByRole('button', { name: en.confirmAnyway }))

    const modal = await screen.findByTestId('previous-plan-modal')
    expect(screen.getByText("Use last cycle's plan for AUG 31?")).toBeTruthy()
    expect(within(modal).getByTestId('previous-plan-group-beforeFarrowingPhase').textContent).toContain('E. coli Vaccine')
    expect(within(modal).getByTestId('previous-plan-group-farrowingPhase').textContent).toContain('Antibiotic Injection')
    expect(within(modal).getByTestId('previous-plan-group-vaxPigletViewLabel').textContent).toContain('Iron Injection')
    expect(within(modal).getAllByRole('checkbox').every((c) => (c as HTMLInputElement).checked)).toBe(true)
    expect(within(modal).getByTestId('previous-plan-apply').textContent).toBe('Use this plan (3)')
  })

  it('unticked items are left out; using it plans the rest for this pregnancy', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('confirmed')])
    vi.mocked(vaxApi.vaccinationRecordApi.previousPlans).mockReset().mockResolvedValueOnce([PLAN]).mockResolvedValue([])

    renderPage()
    fireEvent.click(await screen.findByTestId('use-previous-plan'))
    const modal = screen.getByTestId('previous-plan-modal')
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Iron Injection' }))
    expect(within(modal).getByTestId('previous-plan-apply').textContent).toBe('Use this plan (2)')
    fireEvent.click(within(modal).getByTestId('previous-plan-apply'))

    await waitFor(() =>
      expect(vaxApi.vaccinationRecordApi.applyPreviousPlan).toHaveBeenCalledWith('b2', [PLAN.items[0], PLAN.items[1]]),
    )
    // Used: the modal closes and the card's button goes away.
    await waitFor(() => expect(screen.queryByTestId('previous-plan-modal')).toBeNull())
    await waitFor(() => expect(screen.queryByTestId('use-previous-plan')).toBeNull())
  })

  it('"Not now" closes it; the card keeps the button (with the count) for later', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('confirmed')])
    vi.mocked(vaxApi.vaccinationRecordApi.previousPlans).mockReset().mockResolvedValue([PLAN])

    renderPage()
    const button = await screen.findByTestId('use-previous-plan')
    expect(button.textContent).toBe("Use last cycle's plan (3)")
    fireEvent.click(button)
    fireEvent.click(screen.getByRole('button', { name: en.notNow }))
    expect(screen.queryByTestId('previous-plan-modal')).toBeNull()
    expect(screen.getByTestId('use-previous-plan')).toBeTruthy()
    expect(vaxApi.vaccinationRecordApi.applyPreviousPlan).not.toHaveBeenCalled()
  })

  it('no plan from a last cycle: no button', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('confirmed')])
    vi.mocked(vaxApi.vaccinationRecordApi.previousPlans).mockReset().mockResolvedValue([])

    renderPage()
    await screen.findByTestId('gestation-card')
    expect(screen.queryByTestId('use-previous-plan')).toBeNull()
  })
})
