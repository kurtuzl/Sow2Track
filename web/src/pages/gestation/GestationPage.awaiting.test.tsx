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

  it('All / Caretaker records / You record', async () => {
    renderPage()
    expect((await screen.findByTestId('farrow-filter-all')).textContent).toBe('All (3)')
    expect(screen.getByTestId('farrow-filter-caretaker').textContent).toBe('Caretaker farrows (1)')
    expect(screen.getByTestId('farrow-filter-owner').textContent).toBe('I farrow (2)')
    fireEvent.click(screen.getByTestId('farrow-filter-caretaker'))
    expect(screen.getByText('SOW-c1')).toBeTruthy()
    expect(screen.queryByText('SOW-c2')).toBeNull()
    fireEvent.click(screen.getByTestId('farrow-filter-owner'))
    expect(screen.queryByText('SOW-c1')).toBeNull()
    expect(screen.getByText('SOW-c2')).toBeTruthy()
  })
})

async function openAwaiting() {
  renderPage()
  fireEvent.click(await screen.findByTestId('gestation-tab-awaiting'))
  return screen.getByTestId('awaiting-section')
}

beforeEach(() => {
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

describe('GestationPage — view tabs: Sows in Gestation | Awaiting Confirmation', () => {
  it('shows both tabs with counts; Sows in Gestation is the default view', async () => {
    renderPage()
    const tabs = await screen.findByTestId('gestation-view-tabs')
    const [gestationTab, awaitingTab] = within(tabs).getAllByRole('tab')
    expect(gestationTab.textContent).toBe(`${en.sowsInGestation}1`)
    expect(awaitingTab.textContent).toBe(`${en.awaitingConfirmation}3`)
    expect(gestationTab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('gestation-section')).toBeTruthy()
    expect(screen.getByText('SOW-c1')).toBeTruthy()
    expect(screen.queryByTestId('awaiting-section')).toBeNull()
    expect(screen.queryByText('SOW-u1')).toBeNull()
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

  it('Sows in Gestation cards: 2 per row at most, even heights, Farrowed at the bottom', async () => {
    renderPage()
    const grid = await screen.findByTestId('gestation-grid')
    expect(grid.className).toContain('xl:grid-cols-2')
    expect(grid.className).not.toContain('grid-cols-3')
    // Stretch (no items-start) so cards in a row share one height.
    expect(grid.className).not.toContain('items-start')
    const card = within(grid).getAllByTestId('gestation-card')[0]
    expect(card.className).toContain('h-full')
    expect(card.className).toContain('flex-col')
    expect(within(card).getByRole('button', { name: en.farrowed }).parentElement?.className).toContain('mt-auto')
    // The countdown pill never wraps ("71 days left" on one line).
    expect(within(card).getByTestId('farrowing-countdown-pill').className).toContain('whitespace-nowrap')
  })

  it('switching to Awaiting Confirmation hides the gestation list', async () => {
    const section = await openAwaiting()
    expect(screen.getByTestId('gestation-tab-awaiting').getAttribute('aria-selected')).toBe('true')
    expect(within(section).getByText(en.awaitingSectionHint)).toBeTruthy()
    expect(screen.queryByTestId('gestation-section')).toBeNull()
    expect(screen.queryByText('SOW-c1')).toBeNull()
  })

  it('an empty Awaiting tab says so', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding('c1', 'confirmed', 30)])
    const section = await openAwaiting()
    expect(within(section).getByText(en.awaitingEmpty)).toBeTruthy()
    expect(screen.queryByTestId('awaiting-filter')).toBeNull()
  })
})

describe('GestationPage — Awaiting: Awaiting Check | Needs Rebreeding chips', () => {
  async function openNeedsRebreeding() {
    await openAwaiting()
    fireEvent.click(screen.getByTestId('awaiting-chip-needs-rebreeding'))
    return screen.getByTestId('awaiting-group-needs-rebreeding')
  }

  it('chips are ordered Awaiting Check, then Needs Rebreeding, with counts; Awaiting Check is selected first', async () => {
    await openAwaiting()
    const chips = within(screen.getByTestId('awaiting-filter')).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual([
      `${en.awaitingCheckGroup}(1)`,
      `${en.needsRebreedingGroup}(2)`,
    ])
    expect(screen.getByTestId('awaiting-chip-awaiting-check').getAttribute('aria-pressed')).toBe('true')
    const group = screen.getByTestId('awaiting-group-awaiting-check')
    expect(within(group).getByText('SOW-p1')).toBeTruthy()
    expect(screen.queryByText('SOW-u1')).toBeNull()
  })

  it('Needs Rebreeding shows only unsuccessful breedings', async () => {
    const group = await openNeedsRebreeding()
    expect(within(group).getByText('SOW-u1')).toBeTruthy()
    expect(within(group).getByText('SOW-u2')).toBeTruthy()
    expect(screen.queryByText('SOW-p1')).toBeNull()
  })

  it('defaults to Needs Rebreeding when nothing awaits a check; an empty chip says so', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([breeding('u1', 'unsuccessful', 2)])
    await openAwaiting()
    expect(screen.getByTestId('awaiting-chip-needs-rebreeding').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('SOW-u1')).toBeTruthy()
    fireEvent.click(screen.getByTestId('awaiting-chip-awaiting-check'))
    expect(screen.getByText(en.awaitingGroupEmpty)).toBeTruthy()
  })

  it('cards keep their own height (grid items-start)', async () => {
    await openAwaiting()
    expect(screen.getByTestId('awaiting-group-awaiting-check').className).toContain('items-start')
  })

  it('unsuccessful cards show the return-to-heat chip (bred longest ago first); pending cards do not', async () => {
    await openNeedsRebreeding()
    expect(screen.getAllByTestId('card-heat-chip').map((c) => c.textContent)).toEqual([
      `Day 20 · ${en.heatChipWindow}`,
      `Day 2 · ${en.heatChipBefore}`,
    ])
    fireEvent.click(screen.getByTestId('awaiting-chip-awaiting-check'))
    expect(screen.queryByTestId('card-heat-chip')).toBeNull()
  })

  it('Rebreed opens a modal instead of expanding the card; Cancel closes it', async () => {
    await openNeedsRebreeding()
    fireEvent.click(within(screen.getByTestId('pending-card-u1')).getByRole('button', { name: en.rebreedSow }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('SOW-u1 · Landrace')).toBeTruthy()
    expect(within(dialog).getByTestId('rebreed-heat-info')).toBeTruthy()
    expect(within(screen.getByTestId('pending-card-u1')).queryByTestId('rebreed-heat-info')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: en.cancel }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
