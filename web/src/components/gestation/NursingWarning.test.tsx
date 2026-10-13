// New Breeding for a sow still nursing her last litter (bred within 21 days
// of farrowing): warn first — breeding her ends her nursing care (after-
// farrowing and piglet care become view-only). Cancel or "Breed anyway".

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { BreedingFormModal } from './BreedingFormModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { nursingDayOf } from '../../lib/gestation'
import * as breedingsApi from '../../lib/api/breedings'
import type { Boar, Breeding, Sow } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, create: vi.fn() } }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const today = getTodayString()

const farrowed = (sowId: string, farrowingDate: string) =>
  ({ id: `f-${farrowingDate}`, sowId, farrowingDate, completed: true }) as Breeding

describe('nursingDayOf', () => {
  it('Day N after her latest farrowing, under 21 days; else null', () => {
    const list = [farrowed('s1', '2026-01-01'), farrowed('s1', '2026-10-01'), farrowed('s2', '2026-10-10')]
    expect(nursingDayOf(list, 's1', '2026-10-01')).toBe(0)
    expect(nursingDayOf(list, 's1', '2026-10-21')).toBe(20)
    expect(nursingDayOf(list, 's1', '2026-10-22')).toBeNull()
    // Never farrowed / another sow's litter / a farrowing after that date.
    expect(nursingDayOf(list, 's3', '2026-10-05')).toBeNull()
    expect(nursingDayOf([farrowed('s1', '2026-10-10')], 's1', '2026-10-05')).toBeNull()
  })
})

const SOW = { id: 's1', tagId: 'AUG 31', breed: 'Landrace' } as Sow
const BOAR = { id: 'bo1', boarId: 'BR-1', name: 'Duke', breed: 'Duroc' } as unknown as Boar

function renderModal(breedings: Breeding[]) {
  const onCreated = vi.fn()
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <BreedingFormModal
        open
        onClose={vi.fn()}
        onCreated={onCreated}
        availableSows={[SOW]}
        availableBoars={[BOAR]}
        breedings={breedings}
      />
    </LanguageContext.Provider>,
  )
  const [sowSelect, boarSelect] = screen.getAllByRole('combobox')
  fireEvent.change(sowSelect, { target: { value: 's1' } })
  fireEvent.change(boarSelect, { target: { value: 'bo1' } })
  fireEvent.submit(sowSelect.closest('form')!)
  return onCreated
}

beforeEach(() => {
  vi.mocked(breedingsApi.breedingApi.create).mockReset().mockResolvedValue({ id: 'new' } as Breeding)
})
afterEach(cleanup)

describe('New Breeding — still nursing', () => {
  it('farrowed 5 days ago: warns first; Cancel saves nothing', () => {
    renderModal([farrowed('s1', addDaysToDate(today, -5))])
    const warning = screen.getByTestId('nursing-warning')
    expect(warning.textContent).toContain('AUG 31 is still nursing')
    expect(warning.textContent).toContain('Day 5 after she farrowed')
    fireEvent.click(screen.getByRole('button', { name: en.cancel }))
    expect(screen.queryByTestId('nursing-warning')).toBeNull()
    expect(breedingsApi.breedingApi.create).not.toHaveBeenCalled()
  })

  it('"Breed anyway" records the breeding', async () => {
    const onCreated = renderModal([farrowed('s1', addDaysToDate(today, -5))])
    fireEvent.click(screen.getByRole('button', { name: en.breedAnyway }))
    await waitFor(() => expect(breedingsApi.breedingApi.create).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
  })

  it('weaned (farrowed 30 days ago) or never farrowed: no warning', async () => {
    renderModal([farrowed('s1', addDaysToDate(today, -30))])
    expect(screen.queryByTestId('nursing-warning')).toBeNull()
    await waitFor(() => expect(breedingsApi.breedingApi.create).toHaveBeenCalledTimes(1))
  })
})
