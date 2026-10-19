// Real-farm limits on the Farrowed form (same as the server): Day 105–125
// after breeding, 1–30 piglets (26–30 asked once), and New Breeding dated
// after her last farrowing.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { FarrowingResultModal } from './FarrowingResultModal'
import { BreedingFormModal } from './BreedingFormModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { farrowingDayIssue } from '../../lib/gestation'
import * as breedingsApi from '../../lib/api/breedings'
import { toast } from 'sonner'
import type { Boar, Breeding, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, farrow: vi.fn(), create: vi.fn() } }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const today = getTodayString()

const bredDaysAgo = (n: number) =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'BELLA', breed: 'Landrace', breedingDate: addDaysToDate(today, -n),
    gestationDays: 114, expectedFarrowingDate: addDaysToDate(today, 114 - n), boarId: '', notes: '',
    pregnancyStatus: 'confirmed', breedingAttempts: [], completed: false, createdAt: '',
  }) as Breeding

function withLanguage(ui: React.ReactNode) {
  render(<LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>)
}

function fill(total: number, alive: number, still = 0, mumm = 0) {
  const set = (label: string, value: number) =>
    fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), { target: { value: String(value) } })
  set(en.totalBorn, total)
  set(en.bornAlive, alive)
  set(en.stillborn, still)
  set(en.mummified, mumm)
}
const save = () => screen.getByRole('button', { name: en.saveFarrowingResult }) as HTMLButtonElement

beforeEach(() => {
  vi.mocked(breedingsApi.breedingApi.farrow).mockReset().mockResolvedValue(bredDaysAgo(114))
  vi.mocked(breedingsApi.breedingApi.create).mockReset().mockResolvedValue({ id: 'new' } as Breeding)
  vi.mocked(toast.error).mockReset()
})
afterEach(cleanup)

describe('farrowingDayIssue', () => {
  it('Day 105–125 is fine (same range as previous gestation days)', () => {
    expect(farrowingDayIssue('2026-01-01', addDaysToDate('2026-01-01', 105))).toBeNull()
    expect(farrowingDayIssue('2026-01-01', addDaysToDate('2026-01-01', 125))).toBeNull()
    expect(farrowingDayIssue('2026-01-01', addDaysToDate('2026-01-01', 104))).toEqual({ kind: 'early', day: 104 })
    expect(farrowingDayIssue('2026-01-01', addDaysToDate('2026-01-01', 126))).toEqual({ kind: 'late', day: 126 })
  })
})

describe('Farrowed form — real-farm limits', () => {
  it('Day 45: says too early (use Pregnancy lost) and Save waits', () => {
    withLanguage(<FarrowingResultModal breeding={bredDaysAgo(45)} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByTestId('farrowing-limit-error').textContent).toBe(t('farrowTooEarly', { n: 45 }))
    expect(save().disabled).toBe(true)
  })

  it('Day 140: says too late (check her breeding date)', () => {
    withLanguage(<FarrowingResultModal breeding={bredDaysAgo(140)} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.getByTestId('farrowing-limit-error').textContent).toBe(t('farrowTooLate', { n: 140 }))
  })

  it('0 piglets / over 30: says so and Save waits', () => {
    withLanguage(<FarrowingResultModal breeding={bredDaysAgo(114)} onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(screen.queryByTestId('farrowing-limit-error')).toBeNull()
    fill(0, 0)
    expect(screen.getByTestId('farrowing-limit-error').textContent).toBe(en.noPigletsAtAll)
    expect(save().disabled).toBe(true)
    fill(31, 31)
    expect(screen.getByTestId('farrowing-limit-error').textContent).toBe(t('litterTooBig', { n: 31 }))
  })

  it('26–30 piglets: asked once — Cancel saves nothing, "Save anyway" saves', async () => {
    withLanguage(<FarrowingResultModal breeding={bredDaysAgo(114)} onClose={vi.fn()} onSaved={vi.fn()} />)
    fill(27, 27)
    fireEvent.click(save())
    expect(screen.getByTestId('big-litter-check').textContent).toContain('Big litter: 27 piglets')
    fireEvent.click(screen.getByRole('button', { name: en.cancel }))
    expect(breedingsApi.breedingApi.farrow).not.toHaveBeenCalled()
    fireEvent.click(save())
    fireEvent.click(screen.getByRole('button', { name: en.saveAnyway }))
    // One last look: is this the right sow?
    fireEvent.click(screen.getByTestId('farrowing-confirm-sow-yes'))
    await waitFor(() => expect(breedingsApi.breedingApi.farrow).toHaveBeenCalledTimes(1))
  })

  it('a normal litter on Day 114 saves without questions', async () => {
    withLanguage(<FarrowingResultModal breeding={bredDaysAgo(114)} onClose={vi.fn()} onSaved={vi.fn()} />)
    fill(12, 11, 1)
    fireEvent.click(save())
    expect(screen.queryByTestId('big-litter-check')).toBeNull()
    // One last look: is this the right sow?
    fireEvent.click(screen.getByTestId('farrowing-confirm-sow-yes'))
    await waitFor(() => expect(breedingsApi.breedingApi.farrow).toHaveBeenCalledTimes(1))
  })
})

describe('New Breeding — after her last farrowing', () => {
  it('a date on or before her last farrowing is refused, saying when she farrowed', () => {
    const lastFarrowing = addDaysToDate(today, -40)
    withLanguage(
      <BreedingFormModal
        open
        onClose={vi.fn()}
        onCreated={vi.fn()}
        availableSows={[{ id: 's1', tagId: 'BELLA', breed: 'Landrace' } as Sow]}
        availableBoars={[{ id: 'bo1', boarNumber: 'BR-1', breed: 'Duroc' } as unknown as Boar]}
        breedings={[{ ...bredDaysAgo(154), completed: true, farrowingDate: lastFarrowing }]}
      />,
    )
    const [sowSelect, boarSelect] = screen.getAllByRole('combobox')
    // Date typed first (no sow yet, so no limit on the picker), then the sow.
    const [y, m, d] = lastFarrowing.split('-')
    fireEvent.change(screen.getByLabelText(new RegExp(en.breedingDate)), { target: { value: `${m}${d}${y}` } })
    fireEvent.change(sowSelect, { target: { value: 's1' } })
    fireEvent.change(boarSelect, { target: { value: 'bo1' } })
    fireEvent.submit(sowSelect.closest('form')!)
    expect(toast.error).toHaveBeenCalledWith(t('breedingAfterFarrowing', { date: formatDisplayDate(lastFarrowing, 'en') }))
    expect(breedingsApi.breedingApi.create).not.toHaveBeenCalled()
  })
})
