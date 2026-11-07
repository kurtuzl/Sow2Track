// New Breeding — one cycle at a time: a sow is bred only after her litter is
// weaned (or 37 days after farrowing). Still nursing: record the weaning
// first, right on the form. No live piglets: nothing to wean.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { BreedingFormModal } from './BreedingFormModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { nursingDayOf } from '../../lib/gestation'
import { breedBlockOf } from '../../lib/litterCare'
import * as breedingsApi from '../../lib/api/breedings'
import type { Boar, Breeding, Sow } from '../../lib/types'
import { pickMenu, menuButtons } from '../ui/menuSelectTesting'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, create: vi.fn(), wean: vi.fn() } }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const today = getTodayString()

const farrowed = (sowId: string, farrowingDate: string, over: Partial<Breeding> = {}) =>
  ({ id: `f-${farrowingDate}`, sowId, farrowingDate, completed: true, bornAlive: 10, ...over }) as Breeding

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

describe('breedBlockOf (same rule as the server)', () => {
  it('bred only after her litter is weaned, or 37 days after farrowing; no live piglets: nothing to wean', () => {
    const f = addDaysToDate(today, -20)
    expect(breedBlockOf([farrowed('s1', f)], 's1', today)?.reason).toBe('STILL_NURSING')
    expect(breedBlockOf([farrowed('s1', f, { weanedOn: addDaysToDate(today, -2) })], 's1', today)).toBeNull()
    expect(
      breedBlockOf([farrowed('s1', f, { weanedOn: addDaysToDate(today, -2) })], 's1', addDaysToDate(today, -3))?.reason,
    ).toBe('BEFORE_WEANING')
    expect(breedBlockOf([farrowed('s1', addDaysToDate(today, -40))], 's1', today)).toBeNull()
    expect(breedBlockOf([farrowed('s1', f, { bornAlive: 0 })], 's1', today)).toBeNull()
    expect(breedBlockOf([], 's1', today)).toBeNull()
  })
})

const SOW = { id: 's1', tagId: 'AUG 31', breed: 'Landrace' } as Sow
const BOAR = { id: 'bo1', boarId: 'BR-1', name: 'Duke', breed: 'Duroc' } as unknown as Boar

function renderModal(breedings: Breeding[]) {
  const onCreated = vi.fn()
  const onBreedingUpdated = vi.fn()
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <BreedingFormModal
        open
        onClose={vi.fn()}
        onCreated={onCreated}
        onBreedingUpdated={onBreedingUpdated}
        availableSows={[SOW]}
        availableBoars={[BOAR]}
        breedings={breedings}
      />
    </LanguageContext.Provider>,
  )
  const [sowSelect, boarSelect] = menuButtons()
  pickMenu(sowSelect, 's1')
  // Still nursing: the form hides the boar choice (nothing to pick).
  if (boarSelect.isConnected) pickMenu(boarSelect, 'bo1')
  return { onCreated, onBreedingUpdated, submit: () => fireEvent.submit(sowSelect.closest('form')!) }
}
const createButton = () => screen.getByRole('button', { name: en.createBreeding }) as HTMLButtonElement

beforeEach(() => {
  vi.mocked(breedingsApi.breedingApi.create).mockReset().mockResolvedValue({ id: 'new' } as Breeding)
  vi.mocked(breedingsApi.breedingApi.wean).mockReset()
})
afterEach(cleanup)

describe('New Breeding — one cycle at a time', () => {
  it('farrowed 5 days ago: record the weaning first; Create waits and saves nothing', () => {
    const f = addDaysToDate(today, -5)
    const { submit } = renderModal([farrowed('s1', f)])
    expect(screen.getByTestId('breed-still-nursing').textContent).toContain(
      t('breedBlockedNursing', { sow: 'AUG 31', n: 5 }),
    )
    expect(screen.getByTestId('breed-still-nursing').textContent).toContain(en.breedOnlyAfterWeaning)
    expect(screen.getByTestId('breed-weaning-record').textContent).toContain(en.breedRecordWeaningIfDone)
    // The rest of the form is hidden while she can't be bred.
    expect(screen.queryByTestId('still-needed')).toBeNull()
    expect(screen.queryByText(en.gestationDaysLabel)).toBeNull()
    expect(createButton().disabled).toBe(true)
    submit()
    expect(breedingsApi.breedingApi.create).not.toHaveBeenCalled()
  })

  it('born today: the form says so; her litter can still be recorded (all died / gone early)', () => {
    renderModal([farrowed('s1', today)])
    expect(screen.getByTestId('breed-still-nursing').textContent).toContain(
      t('breedBlockedBornToday', { sow: 'AUG 31', date: formatDisplayDate(today, 'en') }),
    )
    expect(screen.getByTestId('breed-record-weaning')).toBeTruthy()
    expect(createButton().disabled).toBe(true)
  })

  it('"Record weaning" → Weaned → how many → Save saves her weaning (today) and hands back the updated litter', async () => {
    const litter = farrowed('s1', addDaysToDate(today, -25))
    vi.mocked(breedingsApi.breedingApi.wean).mockResolvedValue({ ...litter, weanedOn: today })
    const { onBreedingUpdated } = renderModal([litter])
    fireEvent.click(screen.getByTestId('breed-record-weaning'))
    // The litter window: Weaned, then how many (needed to save).
    fireEvent.click(await screen.findByTestId(`after-farrowing-reason-${litter.id}-weaned`))
    fireEvent.change(screen.getByTestId(`after-farrowing-count-${litter.id}`), { target: { value: '9' } })
    fireEvent.click(screen.getByTestId(`after-farrowing-wean-save-${litter.id}`))
    await waitFor(() =>
      expect(breedingsApi.breedingApi.wean).toHaveBeenCalledWith(
        litter.id,
        expect.objectContaining({ weanedOn: today, reason: 'weaned', weanedCount: 9 }),
      ),
    )
    await waitFor(() => expect(onBreedingUpdated).toHaveBeenCalledWith({ ...litter, weanedOn: today }))
  })

  it('weaned: she can be bred (the note says from when)', async () => {
    const weanedOn = addDaysToDate(today, -3)
    const { submit } = renderModal([farrowed('s1', addDaysToDate(today, -28), { weanedOn })])
    expect(screen.queryByTestId('breed-still-nursing')).toBeNull()
    expect(screen.getByTestId('breeding-date-note').textContent).toBe(
      t('breedWeanedOn', { date: formatDisplayDate(weanedOn, 'en') }),
    )
    // Nursed 25 days: breed her by her heat signs (a tip, no dates).
    expect(screen.getByTestId('breed-heat-soon').textContent).toBe(
      `${t('breedHeatAfterWeaning')} ${t('breedHeatSoon')}`,
    )
    expect(screen.queryByTestId('breed-short-nursing')).toBeNull()
    submit()
    await waitFor(() => expect(breedingsApi.breedingApi.create).toHaveBeenCalledTimes(1))
  })

  it('no live piglets, or 37 days after farrowing: nothing to wean', async () => {
    renderModal([farrowed('s1', addDaysToDate(today, -5), { bornAlive: 0 })])
    expect(screen.queryByTestId('breed-still-nursing')).toBeNull()
    cleanup()
    const { submit } = renderModal([farrowed('s1', addDaysToDate(today, -40))])
    expect(screen.queryByTestId('breed-still-nursing')).toBeNull()
    submit()
    await waitFor(() => expect(breedingsApi.breedingApi.create).toHaveBeenCalledTimes(1))
  })
})
