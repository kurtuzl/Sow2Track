// Her Sow page's Now card: where she is, who does it, the one thing to do
// next — In Gestation, Awaiting Check, After Farrowing, Open.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import { getTodayString } from '../../lib/dates'
import * as breedingsApi from '../../lib/api/breedings'
import { SowNowCard } from './SowNowCard'
import type { Breeding, Caretaker, Sow } from '../../lib/types'
import type { OpenHeatTask, PregnancyCheck } from '../../lib/pregnancyCheck'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, confirm: vi.fn(), markUnsuccessful: vi.fn() } }
})

const en = translations.en
const TODAY = getTodayString()
const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)

const SOW = { id: 's1', tagId: 'BELLA', breed: 'Landrace', createdAt: '2025-02-27T00:00:00Z' } as Sow
const KURT = { id: 'c1', name: 'Kurt', status: 'active' } as Caretaker

const breeding = (over: Partial<Breeding>): Breeding =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'BELLA',
    breed: 'Landrace',
    boarId: '',
    notes: '',
    gestationDays: 114,
    breedingAttempts: [],
    completed: false,
    pregnancyStatus: 'pending',
    ...over,
  }) as Breeding

function show(breedings: Breeding[], extra: { checks?: PregnancyCheck[]; tasks?: OpenHeatTask[] } = {}) {
  return render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <SowNowCard
          sow={SOW}
          breedings={breedings}
          checks={extra.checks ?? []}
          careRecords={[]}
          boars={[]}
          caretakers={[KURT]}
          openHeatTasks={extra.tasks ?? []}
          onReminderSaved={vi.fn()}
          userUid="owner"
          onChanged={vi.fn()}
        />
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('SowNowCard', () => {
  it('In Gestation: Day X of Y, farrowing date, who farrows her (you, or give to a caretaker)', () => {
    const bred = addDaysToDate(TODAY, -32)
    show([breeding({ breedingDate: bred, expectedFarrowingDate: addDaysToDate(bred, 114), pregnancyStatus: 'confirmed' })])
    const card = screen.getByTestId('sow-now-card')
    expect(card.getAttribute('data-stage')).toBe('gestation')
    expect(card.textContent).toContain(t('dayXofY', { day: 32, total: 114 }))
    expect(card.textContent).toContain(t('nowInDays', { n: 82 }))
    expect(screen.getByTestId('now-farrows-her').textContent).toContain(en.heatWhoNobody)
    expect(screen.getByTestId('now-farrows-her').textContent).toContain(en.heatWhoChoose)
    expect(screen.getByTestId('now-next-care').textContent).toContain(en.nowNonePlanned)
  })

  it('Awaiting Check: the two heat checks, who checks her, and Confirm / Not pregnant / Record', async () => {
    const bred = addDaysToDate(TODAY, -28)
    const checks = [
      { id: 'k1', breedingId: 'b1', sowId: 's1', attemptDate: bred, checkDate: addDaysToDate(bred, 26), day: 26, result: 'no-heat', method: 'back-pressure', checkedByName: 'Ana Reyes', checkedByUid: 'ana' },
    ] as PregnancyCheck[]
    vi.mocked(breedingsApi.breedingApi.confirm).mockResolvedValue(breeding({ breedingDate: bred, pregnancyStatus: 'confirmed' }))
    show([breeding({ breedingDate: bred, expectedFarrowingDate: addDaysToDate(bred, 114) })], {
      checks,
      tasks: [{ taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Kurt', dueDate: addDaysToDate(TODAY, 10), round: 2 }],
    })
    expect(screen.getByTestId('sow-now-card').getAttribute('data-stage')).toBe('awaiting')
    expect(screen.getByTestId('now-heat-round-1').textContent).toContain(t('heatRowNoHeat', { day: 26 }))
    expect(screen.getByTestId('now-heat-round-1').textContent).toContain('by Ana Reyes')
    expect(screen.getByTestId('now-heat-round-2').textContent).toContain(en.heatRowUpcoming)
    expect(screen.getByTestId('now-checks-her').textContent).toContain('Kurt')
    expect(screen.getByTestId('now-give-heat').textContent).toBe(en.changeLink)
    // The 2nd window isn't open yet: Record says from when.
    expect((screen.getByTestId('now-record-heat') as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(screen.getByTestId('now-confirm'))
    fireEvent.click(await screen.findByTestId('confirm-pregnant-yes'))
    await waitFor(() => expect(breedingsApi.breedingApi.confirm).toHaveBeenCalledWith('b1'))
  })

  it('After Farrowing: nursing day, litter, who weans her, when she farrowed', () => {
    const farrowed = addDaysToDate(TODAY, -3)
    show([
      breeding({
        breedingDate: addDaysToDate(farrowed, -120),
        expectedFarrowingDate: addDaysToDate(farrowed, -6),
        farrowingDate: farrowed,
        actualGestationDays: 120,
        completed: true,
        pregnancyStatus: 'confirmed',
        totalBorn: 20,
        bornAlive: 20,
        stillborn: 0,
        mummified: 0,
      }),
    ])
    const card = screen.getByTestId('sow-now-card')
    expect(card.getAttribute('data-stage')).toBe('lactating')
    expect(card.textContent).toContain(t('nowNursing', { day: 3, total: 30 }))
    expect(screen.getByTestId('now-litter').textContent).toContain(t('factBornAlive', { n: 20 }))
    expect(screen.getByTestId('now-farrowed').textContent).toContain(t('nowDaysLate', { n: 6 }))
  })

  it('Open after a lost pregnancy: Ready to breed, why the last cycle ended, Rebreed', () => {
    const bred = addDaysToDate(TODAY, -121)
    const lost = addDaysToDate(TODAY, -2)
    show([
      breeding({
        breedingDate: bred,
        expectedFarrowingDate: addDaysToDate(bred, 114),
        pregnancyStatus: 'unsuccessful',
        breedingAttempts: [{ date: bred, result: 'unsuccessful', lostDate: lost, lostReason: 'returned-to-heat' }],
      } as Partial<Breeding>),
    ])
    const card = screen.getByTestId('sow-now-card')
    expect(card.getAttribute('data-stage')).toBe('none')
    expect(card.textContent).toContain(en.nowReadyToBreed)
    expect(screen.getByTestId('now-last-cycle').textContent).toContain(t('nowLostDay', { n: 119 }))
    expect(screen.getByTestId('now-breed').textContent).toBe(t('rebreedTitle', { sow: 'BELLA' }))
  })

  it('Open, never bred: Record breeding', () => {
    show([])
    expect(screen.getByTestId('now-last-cycle').textContent).toContain(en.nowNotBredYet)
    expect(screen.getByTestId('now-breed').textContent).toBe(en.nowRecordBreeding)
  })
})
