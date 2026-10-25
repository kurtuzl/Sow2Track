// Sow in Gestation — view tabs (Sows in Gestation | Awaiting Confirmation,
// each counted) and, on Awaiting, chips (Awaiting Check | Needs Rebreeding).
// Cards keep their own height; Rebreed opens a modal; unsuccessful cards
// show an at-a-glance return-to-heat chip.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { GestationPage } from './GestationPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString, parseISODate, toISODate } from '../../lib/dates'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as caretakersApi from '../../lib/api/caretakers'
import type { Breeding } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/boars')>()
  return { ...actual, boarApi: { ...actual.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn() } }
})

const en = translations.en

function daysAgo(n: number): string {
  const d = parseISODate(getTodayString())
  d.setDate(d.getDate() - n)
  return toISODate(d)
}

const breeding = (id: string, status: Breeding['pregnancyStatus'], bredDaysAgo: number): Breeding =>
  ({
    id,
    sowId: `s-${id}`,
    sowNumber: `SOW-${id}`,
    breed: 'Landrace',
    breedingDate: daysAgo(bredDaysAgo),
    gestationDays: 114,
    expectedFarrowingDate: daysAgo(bredDaysAgo - 114),
    boarId: 'bo1',
    notes: '',
    pregnancyStatus: status,
    breedingAttempts: [{ date: daysAgo(bredDaysAgo), boarId: 'bo1', result: status }],
    completed: false,
  }) as Breeding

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

describe('Sows in Gestation — filter by who records the farrowing', () => {
  beforeEach(() => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      { ...breeding('c1', 'confirmed', 40), farrowingCaretakerId: 'ct1' },
      breeding('c2', 'confirmed', 30),
      breeding('c3', 'confirmed', 20),
    ])
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([])
    vi.mocked(boarsApi.boarApi.list).mockResolvedValue([])
  })
  afterEach(cleanup)

  it('All / I farrow / one chip per caretaker (even at 0)', async () => {
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([
      { id: 'ct1', name: 'Juan', status: 'active' },
      { id: 'ct2', name: 'Ana', status: 'active' },
      { id: 'ct3', name: 'Ben', status: 'pending' },
    ] as never)
    renderPage()
    expect((await screen.findByTestId('farrow-filter-all')).textContent).toBe('All (3)')
    expect(screen.getByTestId('farrow-filter-owner').textContent).toBe('I farrow (2)')
    expect((await screen.findByTestId('farrow-filter-ct1')).textContent).toBe('Juan (1)')
    expect(screen.getByTestId('farrow-filter-ct2').textContent).toBe('Ana (0)')
    // Not joined yet: no chip.
    expect(screen.queryByTestId('farrow-filter-ct3')).toBeNull()
    fireEvent.click(screen.getByTestId('farrow-filter-ct1'))
    expect(screen.getByText('SOW-c1')).toBeTruthy()
    expect(screen.queryByText('SOW-c2')).toBeNull()
    fireEvent.click(screen.getByTestId('farrow-filter-ct2'))
    expect(screen.queryByText('SOW-c1')).toBeNull()
    expect(screen.getByText(en.awaitingGroupEmpty)).toBeTruthy()
    fireEvent.click(screen.getByTestId('farrow-filter-owner'))
    expect(screen.queryByText('SOW-c1')).toBeNull()
    expect(screen.getByText('SOW-c2')).toBeTruthy()
  })
})

beforeEach(() => {
  vi.mocked(caretakersApi.caretakerApi.list).mockReset().mockResolvedValue([])
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(boarsApi.boarApi.list).mockReset().mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([
    breeding('u1', 'unsuccessful', 2),
    breeding('u2', 'unsuccessful', 20),
    breeding('p1', 'pending', 5),
    breeding('c1', 'confirmed', 30),
  ])
})
afterEach(cleanup)

describe('GestationPage — one switch: In Gestation | Awaiting Check | Needs Rebreeding', () => {
  it('three choices with a dot and a count, same as Health; In Gestation is the default', async () => {
    renderPage()
    const tabs = await screen.findByTestId('gestation-view-tabs')
    // Same pill switch as Health / Sows & Boars (grey track, white when picked).
    expect(tabs.className).toContain('bg-neutral-100')
    const [gestationTab, awaitingTab, rebreedTab] = within(tabs).getAllByRole('tab')
    expect(gestationTab.textContent).toBe(`${en.inGestation} (1)`)
    expect(awaitingTab.textContent).toBe(`${en.awaitingCheckGroup} (1)`)
    expect(rebreedTab.textContent).toBe(`${en.needsRebreedingGroup} (2)`)
    expect(gestationTab.getAttribute('aria-selected')).toBe('true')
    expect(gestationTab.className).toContain('bg-white')
    expect(screen.getByTestId('gestation-section')).toBeTruthy()
    expect(screen.getByText('SOW-c1')).toBeTruthy()
    expect(screen.queryByTestId('awaiting-section')).toBeNull()
  })

  it('Sows in Gestation: nearest farrowing on top, overdue first — whatever order the server sends', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding('c-new', 'confirmed', 3), // 111 days left
      breeding('c-mid', 'confirmed', 50), // 64 days left
      breeding('c-late', 'confirmed', 120), // 6 days overdue
      breeding('c-near', 'confirmed', 110), // 4 days left
    ])
    renderPage()
    const section = await screen.findByTestId('gestation-section')
    const order = within(section)
      .getAllByText(/^SOW-c-/)
      .map((el) => el.textContent)
    expect(order).toEqual(['SOW-c-late', 'SOW-c-near', 'SOW-c-mid', 'SOW-c-new'])
  })

  it('Sows in Gestation cards: same width as Sows & Boars (3 per row on wide screens), even heights, Farrowed at the bottom', async () => {
    renderPage()
    const grid = await screen.findByTestId('gestation-grid')
    expect(grid.className).toContain('md:grid-cols-2')
    expect(grid.className).toContain('xl:grid-cols-3')
    // Stretch (no items-start) so cards in a row share one height.
    expect(grid.className).not.toContain('items-start')
    const card = within(grid).getAllByTestId('gestation-card')[0]
    expect(card.className).toContain('h-full')
    expect(card.className).toContain('flex-col')
    expect(within(card).getByRole('button', { name: en.farrowed }).parentElement?.className).toContain('mt-auto')
    // The countdown pill never wraps ("71 days left" on one line).
    expect(within(card).getByTestId('farrowing-countdown-pill').className).toContain('whitespace-nowrap')
  })

  it('Awaiting Check: only breedings waiting for her check, with its own hint', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('gestation-tab-awaiting'))
    const section = screen.getByTestId('awaiting-section')
    expect(screen.getByTestId('gestation-tab-awaiting').getAttribute('aria-selected')).toBe('true')
    expect(within(section).getByText(en.awaitingCheckHint)).toBeTruthy()
    expect(within(screen.getByTestId('awaiting-group-awaiting-check')).getByText('SOW-p1')).toBeTruthy()
    expect(screen.queryByText('SOW-u1')).toBeNull()
    expect(screen.queryByTestId('gestation-section')).toBeNull()
    // Cards keep their own height (grid items-start).
    expect(screen.getByTestId('awaiting-group-awaiting-check').className).toContain('items-start')
    expect(screen.queryByTestId('card-heat-chip')).toBeNull()
  })

  it('Needs Rebreeding: only unsuccessful breedings, bred longest ago first, with the return-to-heat chip', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('gestation-tab-rebreed'))
    const group = screen.getByTestId('awaiting-group-needs-rebreeding')
    expect(screen.getByText(en.needsRebreedingHint)).toBeTruthy()
    expect(within(group).getByText('SOW-u1')).toBeTruthy()
    expect(within(group).getByText('SOW-u2')).toBeTruthy()
    expect(screen.queryByText('SOW-p1')).toBeNull()
    expect(screen.getAllByTestId('card-heat-chip').map((c) => c.textContent)).toEqual([
      `Day 20 · ${en.heatChipWindow}`,
      `Day 2 · ${en.heatChipBefore}`,
    ])
  })

  it('an empty list says so', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding('c1', 'confirmed', 30)])
    renderPage()
    fireEvent.click(await screen.findByTestId('gestation-tab-rebreed'))
    expect(within(screen.getByTestId('awaiting-section')).getByText(en.awaitingGroupEmpty)).toBeTruthy()
  })

  it('Near Farrowing / Overdue stat cards show just those sows; tap again (or Show all) for all', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding('c-near', 'confirmed', 110), // 4 days left
      breeding('c-late', 'confirmed', 120), // overdue
      breeding('c-mid', 'confirmed', 50),
      breeding('p1', 'pending', 5),
    ])
    renderPage()
    // From another list, a stat card brings you back to In Gestation.
    fireEvent.click(await screen.findByTestId('gestation-tab-awaiting'))
    fireEvent.click(screen.getByTestId('gestation-stat-near'))
    expect(screen.getByTestId('gestation-tab-gestation').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('gestation-stat-near').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('SOW-c-near')).toBeTruthy()
    expect(screen.queryByText('SOW-c-late')).toBeNull()
    expect(screen.getByTestId('due-filter-note').textContent).toContain(en.showingNearFarrowing)

    fireEvent.click(screen.getByTestId('gestation-stat-overdue'))
    expect(screen.getByText('SOW-c-late')).toBeTruthy()
    expect(screen.queryByText('SOW-c-near')).toBeNull()
    fireEvent.click(screen.getByTestId('gestation-stat-overdue'))
    expect(screen.getByText('SOW-c-near')).toBeTruthy()
    expect(screen.getByText('SOW-c-mid')).toBeTruthy()

    fireEvent.click(screen.getByTestId('gestation-stat-near'))
    fireEvent.click(screen.getByTestId('due-filter-clear'))
    expect(screen.getByText('SOW-c-late')).toBeTruthy()
    expect(screen.queryByTestId('due-filter-note')).toBeNull()
  })

  it('Who farrows chips only show when the farm has a caretaker', async () => {
    renderPage()
    await screen.findByTestId('gestation-section')
    expect(screen.queryByTestId('farrow-filter')).toBeNull()
  })

  it('Rebreed opens a modal instead of expanding the card; Cancel closes it', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('gestation-tab-rebreed'))
    fireEvent.click(within(screen.getByTestId('pending-card-u1')).getByRole('button', { name: en.rebreedSow }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('SOW-u1 · Landrace')).toBeTruthy()
    expect(within(dialog).getByTestId('rebreed-heat-info')).toBeTruthy()
    expect(within(screen.getByTestId('pending-card-u1')).queryByTestId('rebreed-heat-info')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: en.cancel }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('GestationPage — After Farrowing: until her litter is weaned', () => {
  const farrowed = (id: string, farrowedDaysAgo: number, over: Partial<Breeding> = {}): Breeding =>
    ({
      ...breeding(id, 'confirmed', 114 + farrowedDaysAgo),
      completed: true,
      farrowingDate: daysAgo(farrowedDaysAgo),
      bornAlive: 9,
      ...over,
    }) as Breeding
  const sow = (id: string) => ({ id: `s-${id}`, tagId: `SOW-${id}`, breed: 'Landrace', archived: false })

  it('a status card and a tab; each card: day of nursing, weaning date, piglets — and Record weaning', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('f1'), sow('f2'), sow('w1')] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      farrowed('f1', 12),
      farrowed('f2', 33), // past Day 30: weaning overdue
      farrowed('w1', 20, { weanedOn: daysAgo(2) }), // weaned: Open
      breeding('c1', 'confirmed', 30),
    ])
    const wean = vi.spyOn(breedingsApi.breedingApi, 'wean').mockResolvedValue(farrowed('f1', 12, { weanedOn: getTodayString() }))
    renderPage()
    expect((await screen.findByTestId('gestation-stat-after')).textContent).toContain('2')
    fireEvent.click(screen.getByTestId('gestation-tab-after'))
    const section = screen.getByTestId('after-farrowing-section')
    // Oldest litter (nearest weaning) first; the weaned sow isn't here.
    expect(within(section).getAllByText(/^SOW-/).map((el) => el.textContent)).toEqual(['SOW-f2', 'SOW-f1'])
    const card = screen.getByTestId('after-farrowing-card-f1')
    // Same card as In Gestation: one big number (days to weaning), then rows.
    expect(screen.getByTestId('after-farrowing-weaning-f1').textContent).toBe(`18 ${en.afDaysToWeaning}`)
    expect(card.textContent).toContain(formatTranslation(en.afDayOfNursing, { day: 12, total: 30 }))
    expect(card.textContent).toContain('9 born alive')
    // No care planned: said so (not "nothing due"), with Plan care.
    expect(screen.getByTestId('care-row-f1').textContent).toContain(en.afNoCarePlanned)
    expect(screen.getByTestId('care-row-open-f1').textContent).toContain(en.afPlanCare)
    // Past its day: weaning late, and the full Record weaning button.
    expect(screen.getByTestId('after-farrowing-weaning-f2').textContent).toBe(formatTranslation(en.afWeaningLate, { n: 3 }))
    expect(screen.getByTestId('after-farrowing-wean-f2').textContent).toBe(en.recordWeaningButton)
    // Before its day: only a small "Weaned early?" link.
    expect(screen.getByTestId('after-farrowing-wean-f1').textContent).toBe(en.afWeanedEarly)
    // What happened, and when: all piglets died — saved as that (not "weaned").
    fireEvent.click(screen.getByTestId('after-farrowing-wean-f1'))
    expect(screen.getByText(en.litterEndQuestion)).toBeTruthy()
    fireEvent.click(screen.getByTestId('after-farrowing-reason-f1-died'))
    expect(screen.getByTestId('after-farrowing-wean-save-f1').textContent).toBe(en.litterEndRecordDied)
    fireEvent.click(screen.getByTestId('after-farrowing-wean-save-f1'))
    await vi.waitFor(() => expect(wean).toHaveBeenCalledWith('f1', getTodayString(), 'died'))
    wean.mockRestore()
  })
})
