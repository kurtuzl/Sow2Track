// Real-farm endings on Sow in Gestation: a confirmed pregnancy lost before
// farrowing is marked lost (kept as a failed breeding → Needs Rebreeding,
// with "Pregnancy lost · date · reason"), an archived sow's breeding isn't
// listed, and Farrowed with no live piglets says her piglet plans go.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { GestationPage } from './GestationPage'
import { FarrowingResultModal } from '../../components/gestation/FarrowingResultModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import type { Breeding, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn(), markLost: vi.fn() } }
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
    vaccinationRecordApi: { ...actual.vaccinationRecordApi, list: vi.fn(async () => []), previousPlans: vi.fn(async () => []) },
  }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const today = getTodayString()

const breeding = (id: string, sowId: string, over: Partial<Breeding> = {}): Breeding =>
  ({
    id,
    sowId,
    sowNumber: `SOW-${id}`,
    breed: 'Landrace',
    breedingDate: addDaysToDate(today, -50),
    gestationDays: 114,
    expectedFarrowingDate: addDaysToDate(today, 64),
    boarId: 'bo1',
    notes: '',
    pregnancyStatus: 'confirmed',
    breedingAttempts: [{ date: addDaysToDate(today, -50), boarId: 'bo1', result: 'confirmed' }],
    completed: false,
    ...over,
  }) as Breeding

const sow = (id: string, archived = false) => ({ id, tagId: `SOW-${id}`, breed: 'Landrace', archived }) as Sow

function renderWithLang(ui: React.ReactNode) {
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(boarsApi.boarApi.list).mockReset().mockResolvedValue([])
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([sow('s1')])
})
afterEach(cleanup)

describe('Pregnancy lost', () => {
  it('"Pregnancy lost?" asks when and what happened, then she moves to Needs Rebreeding with the reason', async () => {
    const b = breeding('b1', 's1')
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([b])
    vi.mocked(breedingsApi.breedingApi.markLost).mockReset().mockResolvedValue({
      ...b,
      pregnancyStatus: 'unsuccessful',
      breedingAttempts: [{ ...b.breedingAttempts[0], result: 'unsuccessful', lostDate: today, lostReason: 'aborted' }],
    })
    renderWithLang(<GestationPage />)

    fireEvent.click(await screen.findByTestId('pregnancy-lost'))
    const modal = screen.getByTestId('pregnancy-lost-modal')
    expect(screen.getByText('Pregnancy lost — SOW-b1')).toBeTruthy()
    // A reason is required: saving without one says so, in red.
    fireEvent.click(within(modal).getByTestId('pregnancy-lost-save'))
    expect(within(modal).getByText(en.pickWhatHappened)).toBeTruthy()
    expect(breedingsApi.breedingApi.markLost).not.toHaveBeenCalled()
    fireEvent.click(within(modal).getByLabelText(en.lostReasonAborted))
    fireEvent.click(within(modal).getByTestId('pregnancy-lost-save'))

    await waitFor(() =>
      expect(breedingsApi.breedingApi.markLost).toHaveBeenCalledWith('b1', { lostDate: today, reason: 'aborted' }),
    )
    await waitFor(() => expect(screen.queryByTestId('pregnancy-lost-modal')).toBeNull())
    // Not in Sows in Gestation any more — under Needs Rebreeding, with the reason.
    fireEvent.click(screen.getByTestId('gestation-tab-rebreed'))
    const chip = await screen.findByTestId('card-lost-chip')
    expect(chip.textContent).toBe(`Pregnancy lost · ${formatDisplayDate(today, 'en')} · ${en.lostReasonAborted}`)
    expect(screen.queryByTestId('card-heat-chip')).toBeNull()
  })

  it('"Sow died?" on her card opens her Archive window with Died already picked', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('b1', 's1')])
    function SowProbe() {
      const state = useLocation().state as { openArchive?: boolean; archiveReason?: string } | null
      return <p data-testid="sow-probe">{`${state?.openArchive}:${state?.archiveReason}`}</p>
    }
    render(
      <MemoryRouter initialEntries={['/gestation']}>
        <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
          <Routes>
            <Route path="/gestation" element={<GestationPage />} />
            <Route path="/sows/:id" element={<SowProbe />} />
          </Routes>
        </LanguageContext.Provider>
      </MemoryRouter>,
    )
    const link = await screen.findByTestId('sow-died')
    expect(link.textContent).toBe(en.sowDiedLink)
    fireEvent.click(link)
    expect((await screen.findByTestId('sow-probe')).textContent).toBe('true:died')
  })

  it('an archived sow (died / sold) is not listed', async () => {
    vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([sow('s1'), sow('s2', true)])
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding('b1', 's1'), breeding('b2', 's2')])
    renderWithLang(<GestationPage />)
    expect(await screen.findByText('SOW-b1')).toBeTruthy()
    expect(screen.queryByText('SOW-b2')).toBeNull()
  })
})

describe('Farrowed with no live piglets', () => {
  it('says her piglet plans will be removed — only when born alive is 0', () => {
    renderWithLang(<FarrowingResultModal breeding={breeding('b1', 's1')} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByTestId('no-live-piglets-note')).toBeNull()
    fireEvent.change(screen.getByLabelText(new RegExp(en.bornAlive)), { target: { value: '0' } })
    expect(screen.getByTestId('no-live-piglets-note').textContent).toBe(en.noLivePigletsNote)
    fireEvent.change(screen.getByLabelText(new RegExp(en.bornAlive)), { target: { value: '8' } })
    expect(screen.queryByTestId('no-live-piglets-note')).toBeNull()
  })
})
