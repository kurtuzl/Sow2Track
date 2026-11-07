// Short list: the rows wear their cards' own colours (never new ones), the
// switch is remembered on this device, one card opens at a time, and the
// tip shows once.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate as addDays } from '../../lib/vaccinationTimeline'
import type { Breeding, HealthAssessment, Sow } from '../../lib/types'
import { SowCard } from '../sows/SowCard'
import { SowShortRow } from '../sows/SowShortRow'
import { AfterFarrowingShortRow, AwaitingShortRow, GestationShortRow } from '../gestation/BreedingShortRows'
import { HealthShortRow } from '../sowCondition/HealthShortRow'
import { OpenCard, ShortListSwitch, ShortListTip } from './ShortList'
import { useShortList } from '../../hooks/useShortList'
import gestationCardSrc from '../gestation/GestationCard.tsx?raw'
import afterCardSrc from '../gestation/AfterFarrowingCard.tsx?raw'
import pendingCardSrc from '../gestation/PendingBreedingCard.tsx?raw'
import healthPageSrc from '../../pages/sowCondition/SowConditionPage.tsx?raw'

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>
    </MemoryRouter>,
  )
const today = getTodayString()
const SOW = { id: 's1', tagId: 'LUNA', breed: 'Duroc', pen: '2', status: 'Open', archived: false } as unknown as Sow
const breeding = (over: Partial<Breeding>): Breeding =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'LUNA', breed: 'Duroc', breedingDate: addDays(today, -10),
    gestationDays: 114, expectedFarrowingDate: addDays(today, 104), boarId: '', notes: '',
    pregnancyStatus: 'pending', breedingAttempts: [], completed: false, createdAt: '2026-10-01',
    ...over,
  }) as Breeding
/** The classes of an element as a set. */
const classes = (el: Element | null) => new Set((el?.getAttribute('class') ?? '').split(/\s+/).filter(Boolean))
const colourClasses = (el: Element | null) => [...classes(el)].filter((c) => /^(bg|text)-(emerald|amber|pink|blue|red)-/.test(c))

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('Sow & Boar row = her SowCard', () => {
  const cases: [string, Breeding[]][] = [
    ['in gestation', [breeding({ pregnancyStatus: 'confirmed' })]],
    ['awaiting check', [breeding({})]],
    ['after farrowing', [breeding({ completed: true, pregnancyStatus: 'confirmed', farrowingDate: addDays(today, -5), bornAlive: 9 })]],
    ['open', []],
  ]
  it.each(cases)('%s: same badge colour, stage and status line as the card', (_name, breedings) => {
    wrap(<SowCard sow={SOW} breedings={breedings} />)
    const cardTone = document.querySelector('[data-tone]')!.getAttribute('data-tone')
    const cardBadge = document.querySelector('[data-tone] span.size-10')
    const cardStatus = screen.getByTestId('sow-card-status').textContent!
    cleanup()
    wrap(<SowShortRow sow={SOW} breedings={breedings} onOpen={() => {}} />)
    const row = screen.getByTestId('sow-row-s1')
    expect(row.getAttribute('data-tone')).toBe(cardTone)
    expect(colourClasses(screen.getByTestId('sow-row-badge'))).toEqual(colourClasses(cardBadge))
    expect(cardStatus).toContain(screen.getByTestId('sow-row-status').textContent!)
  })
})

describe('Breeding & Farrowing rows = their cards', () => {
  const strip = () => [...classes(screen.getByTestId('breeding-row-strip'))].find((c) => c.startsWith('bg-'))!
  const big = () => [...classes(screen.getByTestId('breeding-row-big').firstElementChild)].find((c) => c.startsWith('text-'))!

  it.each([
    [104, 'onTrack'],
    [5, 'near'],
    [-2, 'overdue'],
  ])('gestation, %i days left: the card\'s %s strip and number colour', (left, tone) => {
    wrap(
      <GestationShortRow
        breeding={breeding({ pregnancyStatus: 'confirmed', expectedFarrowingDate: addDays(today, left) })}
        pen="2"
        pens={['2']}
        onOpen={() => {}}
        onFarrowed={() => {}}
      />,
    )
    expect(gestationCardSrc).toContain(`${tone}: { strip: '${strip()}', box: `)
    expect(gestationCardSrc).toMatch(new RegExp(`${tone}: \\{ strip: '${strip()}', box: '[^']+', big: '${big()}' \\}`))
  })

  it.each([
    [-5, 'onTrack', 'bg-pink-500'],
    [-30, 'today', 'bg-amber-400'],
    [-33, 'late', 'bg-red-500'],
  ])('after farrowing, farrowed %i days ago: the card\'s %s colour (pink on track)', (ago, tone, expected) => {
    wrap(
      <AfterFarrowingShortRow
        breeding={breeding({ completed: true, pregnancyStatus: 'confirmed', farrowingDate: addDays(today, ago) })}
        pen="Farrowing 1"
        pens={['Farrowing 1']}
        onOpen={() => {}}
      />,
    )
    expect(strip()).toBe(expected)
    expect(afterCardSrc).toMatch(new RegExp(`${tone}: \\{ strip: '${strip()}', box: '[^']+', big: '${big()}' \\}`))
  })

  it('awaiting check: amber strip; not pregnant: red strip — as the card', () => {
    wrap(<AwaitingShortRow breeding={breeding({})} pen="" pens={[]} onOpen={() => {}} />)
    expect(pendingCardSrc).toContain(`'h-1 ${strip()}'`)
    cleanup()
    wrap(<AwaitingShortRow breeding={breeding({ pregnancyStatus: 'unsuccessful' })} pen="" pens={[]} onOpen={() => {}} />)
    expect(pendingCardSrc).toContain(`'h-[3px] ${strip()}'`)
  })

  it('gestation row: Farrowed works from the row; the rest of the row opens her card', () => {
    const onFarrowed = vi.fn()
    const onOpen = vi.fn()
    wrap(<GestationShortRow breeding={breeding({ pregnancyStatus: 'confirmed' })} pen="2" pens={['2']} onOpen={onOpen} onFarrowed={onFarrowed} />)
    fireEvent.click(screen.getByTestId('breeding-row-farrowed-b1'))
    expect(onFarrowed).toHaveBeenCalledTimes(1)
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('breeding-row-open-b1'))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('Health row = her Health card', () => {
  const assessment = (riskLevel: 'low' | 'medium' | 'high') =>
    ({ id: 'a1', sowId: 's1', riskLevel, assessmentDate: addDays(today, -3), riskIndicators: [] }) as unknown as HealthAssessment

  it.each([
    ['high', 'shadow-[inset_3px_0_0_#ef4444]'],
    ['medium', 'shadow-[inset_3px_0_0_#f59e0b]'],
  ] as const)('%s: the same red / amber edge as the card', (risk, edge) => {
    wrap(<HealthShortRow sow={SOW} stage="gestation" breeding={null} latestAssessment={assessment(risk)} hasAssessmentToday={false} pens={[]} onOpen={() => {}} />)
    expect(classes(screen.getByTestId('health-row-s1')).has(edge)).toBe(true)
    expect(healthPageSrc).toContain(`'${edge}'`)
  })

  it('stage dots are the card\'s own', () => {
    for (const [stage, dot] of [
      ['gestation', 'bg-emerald-500'],
      ['lactating', 'bg-pink-500'],
      ['bred', 'bg-amber-400'],
      ['open', 'bg-blue-500'],
    ] as const) {
      wrap(<HealthShortRow sow={SOW} stage={stage} breeding={null} latestAssessment={null} hasAssessmentToday={false} pens={[]} onOpen={() => {}} />)
      expect(document.querySelector(`.${dot}`)).not.toBeNull()
      expect(healthPageSrc).toContain(`'${dot}'`)
      cleanup()
    }
  })

  it('no check yet: "Not Assessed" grey badge, as the card', () => {
    wrap(<HealthShortRow sow={SOW} stage="open" breeding={null} latestAssessment={null} hasAssessmentToday={false} pens={[]} onOpen={() => {}} />)
    expect(screen.getByTestId('health-row-badge').textContent).toBe('Not Assessed')
  })
})

function Harness({ ids }: { ids: string[] }) {
  const sl = useShortList('sows')
  return (
    <>
      <ShortListSwitch on={sl.on} onChange={sl.setOn} />
      {sl.showTip && <ShortListTip onOk={sl.dismissTip} />}
      {sl.on &&
        ids.map((id) =>
          sl.openId === id ? (
            <OpenCard key={id} id={id} onHide={sl.close}>
              <p>card {id}</p>
            </OpenCard>
          ) : (
            <button key={id} type="button" data-testid={`row-${id}`} onClick={() => sl.toggle(id)}>
              row {id}
            </button>
          ),
        )}
    </>
  )
}

describe('Short list switch', () => {
  beforeEach(() => localStorage.clear())

  it('off by default; on is remembered on this device', () => {
    wrap(<Harness ids={['a']} />)
    expect(screen.getByTestId('short-list').getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByTestId('row-a')).toBeNull()
    fireEvent.click(screen.getByTestId('short-list'))
    expect(screen.getByTestId('row-a')).toBeTruthy()
    expect(localStorage.getItem('sow2track.shortList.sows')).toBe('on')
    cleanup()
    wrap(<Harness ids={['a']} />)
    expect(screen.getByTestId('short-list').getAttribute('aria-checked')).toBe('true')
  })

  it('one card open at a time; Hide closes it', () => {
    wrap(<Harness ids={['a', 'b']} />)
    fireEvent.click(screen.getByTestId('short-list'))
    fireEvent.click(screen.getByTestId('row-a'))
    expect(screen.getByTestId('short-open-a')).toBeTruthy()
    fireEvent.click(screen.getByTestId('row-b'))
    expect(screen.queryByTestId('short-open-a')).toBeNull()
    expect(screen.getByTestId('short-open-b')).toBeTruthy()
    fireEvent.click(screen.getByTestId('short-hide-b'))
    expect(screen.queryByTestId('short-open-b')).toBeNull()
  })

  it('the tip shows once', () => {
    wrap(<Harness ids={['a']} />)
    fireEvent.click(screen.getByTestId('short-list'))
    fireEvent.click(screen.getByTestId('short-list-tip-ok'))
    expect(screen.queryByTestId('short-list-tip')).toBeNull()
    cleanup()
    wrap(<Harness ids={['a']} />)
    expect(screen.queryByTestId('short-list-tip')).toBeNull()
  })
})
