// Early warnings: shown on the form as soon as something is picked or typed
// (red = not allowed, the button waits; amber = unusual, still asked once),
// so no button fails with a surprise after the click.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { BreedingFormModal } from '../gestation/BreedingFormModal'
import { FarrowingResultModal } from '../gestation/FarrowingResultModal'
import { VaxRecordCard } from '../sowCondition/vaccination/VaxRecordCard'
import { SowRegistrationForm } from '../../pages/sows/SowRegistrationForm'
import { GestationPage } from '../../pages/gestation/GestationPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { formatDisplayDate, getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as breedingsApi from '../../lib/api/breedings'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import type { Boar, Breeding, Sow, VaccinationRecord } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return { ...a, sowApi: { ...a.sowApi, list: vi.fn(), create: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (o) => {
  const a = await o<typeof import('../../lib/api/boars')>()
  return { ...a, boarApi: { ...a.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn(), create: vi.fn(), remove: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', () => ({
  pregnancyCheckApi: { list: vi.fn(async () => []), overview: vi.fn(async () => ({ checks: [], openTasks: [] })), record: vi.fn(), remove: vi.fn() },
}))
vi.mock('../../lib/api/vaccinationRecords', async (o) => {
  const a = await o<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...a, vaccinationRecordApi: { ...a.vaccinationRecordApi, list: vi.fn(), previousPlans: vi.fn(async () => []) } }
})

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const today = getTodayString()
const fmt = (d: string) => formatDisplayDate(d, 'en')

function withLanguage(ui: React.ReactNode) {
  render(
    <MemoryRouter>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>
    </MemoryRouter>,
  )
}

const breeding = (over: Partial<Breeding> = {}) =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'AYUNS', breed: 'Landrace', breedingDate: addDaysToDate(today, -114),
    gestationDays: 114, expectedFarrowingDate: today, boarId: '', notes: '', pregnancyStatus: 'confirmed',
    breedingAttempts: [], completed: false, createdAt: '', ...over,
  }) as Breeding

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(boarsApi.boarApi.list).mockReset().mockResolvedValue([])
})
afterEach(cleanup)

describe('New Breeding — before Create', () => {
  const renderForm = (lastFarrowing: string) =>
    withLanguage(
      <BreedingFormModal
        open
        onClose={vi.fn()}
        onCreated={vi.fn()}
        availableSows={[{ id: 's1', tagId: 'AYUNS', breed: 'Landrace' } as Sow]}
        availableBoars={[{ id: 'bo1', boarNumber: 'BR-1', breed: 'Duroc' } as unknown as Boar]}
        breedings={[breeding({ completed: true, farrowingDate: lastFarrowing })]}
      />,
    )

  it('nothing picked: Create waits, saying what is still needed', () => {
    renderForm(addDaysToDate(today, -60))
    expect(screen.getByTestId('still-needed').textContent).toBe(t('stillNeeded', { items: `${en.sow}, ${en.boar}` }))
    expect((screen.getByRole('button', { name: en.createBreeding }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('she farrowed today: the date starts empty and the form says from when she can be bred', () => {
    renderForm(today)
    const [sowSelect] = screen.getAllByRole('combobox')
    fireEvent.change(sowSelect, { target: { value: 's1' } })
    expect(screen.getByTestId('breeding-date-note').textContent).toBe(
      t('canBreedFrom', { sow: 'AYUNS', date: fmt(today), from: fmt(addDaysToDate(today, 1)) }),
    )
    expect(screen.getByTestId('breeding-date-note').getAttribute('data-tone')).toBe('info')
    expect((screen.getByRole('button', { name: en.createBreeding }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('still nursing: the amber note shows as soon as the sow is picked (before Create)', () => {
    renderForm(addDaysToDate(today, -5))
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 's1' } })
    expect(screen.getByTestId('nursing-note').textContent).toBe(t('nursingWarnBody', { n: 5 }))
  })
})

describe('Farrowed — before Save', () => {
  it('Save waits for all four numbers; 27 piglets shows the amber note as you type', () => {
    withLanguage(<FarrowingResultModal breeding={breeding()} onClose={vi.fn()} onSaved={vi.fn()} />)
    const save = () => screen.getByRole('button', { name: en.saveFarrowingResult }) as HTMLButtonElement
    expect(save().disabled).toBe(true)
    expect(screen.getByTestId('still-needed').textContent).toContain(en.totalBorn)
    const set = (label: string, v: number) =>
      fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), { target: { value: String(v) } })
    set(en.totalBorn, 27)
    set(en.bornAlive, 27)
    set(en.stillborn, 0)
    set(en.mummified, 0)
    expect(screen.getByTestId('big-litter-note').textContent).toBe(t('bigLitterNote', { n: 27 }))
    expect(save().disabled).toBe(false)
  })
})

describe('Register Sow — a used ID', () => {
  it('says so while typing (any case) and Add waits', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ id: 'x', tagId: 'BELLA' } as Sow])
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText(new RegExp(`^${en.sow} ID`)), { target: { value: 'bella' } })
    expect(await screen.findByText(t('idAlreadyUsed', { id: 'bella' }))).toBeTruthy()
    expect((screen.getByRole('button', { name: en.addSow }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Vaccination & Care — Assign to caretaker', () => {
  it('a sow with no caretaker: Assign is greyed out with the reason on the card', () => {
    const record = {
      id: 'v1', sowId: 's1', breedingId: 'b1', type: 'sow', name: 'E. coli', category: 'vaccine', notes: '',
      timingKey: '2w-bf', scheduledDate: addDaysToDate(today, 10), completed: false, isAdHoc: false, task: null,
    } as unknown as VaccinationRecord
    withLanguage(
      <VaxRecordCard
        record={record}
        busy={false}
        onComplete={vi.fn()}
        onUndo={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onAssign={vi.fn()}
        assignBlockedReason={en.vaxAssignNoCaretaker}
      />,
    )
    fireEvent.click(screen.getByText('E. coli')) // open the card's actions
    expect((screen.getByTestId('vax-assign-to-caretaker') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('vax-assign-blocked').textContent).toBe(en.vaxAssignNoCaretaker)
  })
})

describe('Delete breeding — care marked done', () => {
  it('the delete window says so up front and Delete waits', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ id: 's1', tagId: 'AYUNS', archived: false } as Sow])
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding({ expectedFarrowingDate: addDaysToDate(today, 30), breedingDate: addDaysToDate(today, -84) })])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([
      { id: 'pen', breedingId: 'b1', sowId: 's1', type: 'sow', name: 'Transfer to Farrowing Pen', completed: true } as unknown as VaccinationRecord,
    ])
    withLanguage(<GestationPage />)
    fireEvent.click(await screen.findByRole('button', { name: en.deleteBreeding }))
    expect((await screen.findByTestId('delete-blocked-note')).textContent).toBe(en.deleteBlockedDoneCare)
    expect((screen.getByRole('button', { name: en.delete }) as HTMLButtonElement).disabled).toBe(true)
  })
})
