// Early warnings: shown on the form as soon as something is picked or typed
// (red = not allowed, the button waits; amber = unusual, still asked once),
// so no button fails with a surprise after the click.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { BreedingFormModal } from '../gestation/BreedingFormModal'
import { EditBreedingModal } from '../gestation/EditBreedingModal'
import { InviteCaretakerModal } from '../caretakers/InviteCaretakerModal'
import { AddEditVaxRecordModal } from '../sowCondition/vaccination/AddEditVaxRecordModal'
import { AuthContext, type AuthContextValue } from '../../context/auth-context'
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
vi.mock('../../lib/api/healthAssessments', () => ({
  healthAssessmentApi: { list: vi.fn(async () => [{ id: 'h1', breedingId: 'b1' }]) },
}))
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

  it('she farrowed today: the date starts empty; the note says she is nursing, the usual time (Day 25–35) and the earliest date', () => {
    renderForm(today)
    const [sowSelect] = screen.getAllByRole('combobox')
    fireEvent.change(sowSelect, { target: { value: 's1' } })
    expect(screen.getByTestId('breeding-date-note').textContent).toBe(
      `${t('breedFarrowedToday', { sow: 'AYUNS', date: fmt(today) })} ${t('breedUsualWindowFuture', {
        from: fmt(addDaysToDate(today, 25)),
        to: fmt(addDaysToDate(today, 35)),
        earliest: fmt(addDaysToDate(today, 1)),
      })}`,
    )
    expect(screen.getByTestId('breeding-date-note').getAttribute('data-tone')).toBe('tip')
    // No date can be right yet: the field says from when instead of an empty calendar.
    expect(screen.getByTestId('breeding-date-unavailable').textContent).toBe(t('breedDateAvailableFrom', { date: fmt(addDaysToDate(today, 1)) }))
    expect((screen.getByRole('button', { name: en.createBreeding }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('still nursing: the amber note shows as soon as the sow is picked (before Create)', () => {
    renderForm(addDaysToDate(today, -5))
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 's1' } })
    expect(screen.getByTestId('nursing-note').textContent).toBe(
      t('nursingWarnBody', { n: 5, from: fmt(addDaysToDate(today, 20)), to: fmt(addDaysToDate(today, 30)) }),
    )
  })

  const openCare = (breedingId: string) =>
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([
      { id: 'p1', breedingId, sowId: 's1', type: 'piglet', timingKey: 'd21', completed: false, scheduledDate: today } as VaccinationRecord,
      { id: 'p2', breedingId, sowId: 's1', type: 'piglet', timingKey: 'd24', completed: false, scheduledDate: today } as VaccinationRecord,
      { id: 's1', breedingId, sowId: 's1', type: 'sow', timingKey: '4w-af', completed: false, scheduledDate: today } as VaccinationRecord,
    ])

  it('still nursing with care open: the note says what stays open and what closes — never blocks', async () => {
    openCare(breeding().id)
    renderForm(addDaysToDate(today, -5))
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 's1' } })
    const care = await screen.findByTestId('breed-open-care')
    expect(care.textContent).toContain(t('breedPigletCareOpen', { date: fmt(addDaysToDate(today, 32)), n: 2 }))
    expect(care.textContent).toContain(t('breedSowCareCloses', { n: 1 }))
  })

  it('Day 21–37 (a normal time to breed again): only a calm note, when her litter still has care open', async () => {
    openCare(breeding().id)
    renderForm(addDaysToDate(today, -25))
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 's1' } })
    expect(screen.queryByTestId('nursing-note')).toBeNull()
    const note = await screen.findByTestId('litter-care-note')
    expect(note.getAttribute('data-tone')).toBe('tip')
    expect(note.textContent).toContain(t('breedPigletCareOpen', { date: fmt(addDaysToDate(today, 12)), n: 2 }))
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

describe('Delete breeding — she has records on it', () => {
  it('same warning + code as deleting a sow: what goes, she is pregnant, Pregnancy lost instead', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ id: 's1', tagId: 'AYUNS', archived: false } as Sow])
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([breeding({ expectedFarrowingDate: addDaysToDate(today, 30), breedingDate: addDaysToDate(today, -84) })])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([
      { id: 'pen', breedingId: 'b1', sowId: 's1', type: 'sow', name: 'Transfer to Farrowing Pen', completed: true } as unknown as VaccinationRecord,
    ])
    withLanguage(<GestationPage />)
    fireEvent.click(await screen.findByRole('button', { name: en.deleteBreeding }))
    const dialog = await screen.findByTestId('delete-with-code')
    expect(dialog.textContent).toContain(t('deleteBreedingCodeTitle', { sow: breeding().sowNumber }))
    // What goes: the breeding, her health check, the care done on it.
    const items = screen.getAllByTestId('delete-items')[0].textContent
    expect(items).toContain(t('deleteLineHealthChecks', { n: 1 }))
    expect(items).toContain(t('deleteLineCareRecords', { n: 1 }))
    expect(dialog.textContent).toContain(t('deletePregnantNote', { day: 84 }))
    // Delete waits for the code.
    expect((screen.getByTestId('delete-with-code-confirm') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('archive-instead').textContent).toBe(en.pregnancyLostInstead)
    fireEvent.click(screen.getByTestId('archive-instead'))
    expect(screen.queryByTestId('delete-with-code')).toBeNull()
  })
})

describe('Delete breeding — nothing recorded', () => {
  it('waiting for her check: a quick Delete that says which one and what else goes', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ id: 's9', tagId: 'FOR TEST', breed: 'Landrace', archived: false } as Sow])
    vi.mocked(boarsApi.boarApi.list).mockResolvedValue([{ id: 'boar1', boarNumber: 'BRAHH' } as Boar])
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([
      breeding({ id: 'b9', sowId: 's9', sowNumber: 'FOR TEST', boarId: 'boar1', pregnancyStatus: 'pending', breedingDate: addDaysToDate(today, -1), expectedFarrowingDate: addDaysToDate(today, 113) }),
    ])
    vi.mocked(breedingsApi.breedingApi.remove).mockResolvedValue(undefined)
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([])
    withLanguage(<GestationPage />)
    fireEvent.click(await screen.findByTestId('gestation-tab-awaiting'))
    fireEvent.click(await screen.findByRole('button', { name: en.deleteBreeding }))
    const dialog = await screen.findByTestId('delete-breeding-quick')
    // Which one: sow · breed, bred on / boar, where she is now.
    const summary = within(dialog).getByTestId('delete-summary').textContent
    expect(summary).toContain('FOR TEST · Landrace')
    expect(summary).toContain(t('deleteSummaryBred', { date: fmt(addDaysToDate(today, -1)), boar: 'BRAHH' }))
    expect(summary).toContain(t('deleteSummaryWaiting', { n: 1 }))
    // What else goes — a light note, no code.
    const also = within(dialog).getByTestId('delete-also').textContent
    expect(also).toContain(en.deleteAlsoHeatMine)
    expect(also).toContain(en.deleteAlsoHeatReminders)
    expect(also).toContain(en.deleteBackToOpen)
    expect(screen.queryByTestId('delete-with-code')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: en.delete }))
    await waitFor(() => expect(breedingsApi.breedingApi.remove).toHaveBeenCalledWith('b9', { withRecords: true }))
  })

  it('confirmed pregnant: always the warning + code, even with nothing recorded', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([{ id: 's8', tagId: 'OCT 2', archived: false } as Sow])
    vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([
      breeding({ id: 'b8', sowId: 's8', sowNumber: 'OCT 2', breedingDate: addDaysToDate(today, -13), expectedFarrowingDate: addDaysToDate(today, 101) }),
    ])
    vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([])
    withLanguage(<GestationPage />)
    fireEvent.click(await screen.findByRole('button', { name: en.deleteBreeding }))
    const dialog = await screen.findByTestId('delete-with-code')
    expect(within(dialog).getByTestId('delete-summary').textContent).toContain(
      t('deleteSummaryPregnant', { n: 13, date: fmt(addDaysToDate(today, 101)) }),
    )
    expect(screen.queryByTestId('delete-breeding-quick')).toBeNull()
  })
})

describe('Edit Breeding — before Update', () => {
  it('says from when she can be bred (her last farrowing); the picker keeps the date after it', () => {
    const lastFarrowing = addDaysToDate(today, -20)
    const active = breeding({ id: 'b2', pregnancyStatus: 'pending', breedingDate: addDaysToDate(today, -2), breedingAttempts: [] })
    withLanguage(
      <EditBreedingModal
        breeding={active}
        boars={[]}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
        breedings={[active, breeding({ completed: true, farrowingDate: lastFarrowing })]}
      />,
    )
    const update = () => screen.getByRole('button', { name: en.updateBreeding }) as HTMLButtonElement
    // Why the date can't go earlier is said up front (grey: the date is fine).
    const note = screen.getByTestId('edit-breeding-date-note')
    expect(note.textContent).toBe(
      t('canBreedFrom', { sow: 'AYUNS', date: fmt(lastFarrowing), from: fmt(addDaysToDate(lastFarrowing, 1)) }),
    )
    expect(note.getAttribute('data-tone')).toBe('info')
    expect(update().disabled).toBe(false)
    const [y, m, d] = lastFarrowing.split('-')
    fireEvent.change(screen.getByLabelText(new RegExp(en.breedingDate)), { target: { value: `${m}${d}${y}` } })
    // The picker itself refuses that date (it starts the day after) — nothing changes.
    expect(update().disabled).toBe(false)
  })
})

describe('Invite caretaker — while typing', () => {
  it('a used email (any case) or an incomplete one is said right away; Send waits', () => {
    withLanguage(<InviteCaretakerModal onClose={vi.fn()} onInvited={vi.fn()} takenEmails={['maria@farm.com']} />)
    const send = () => screen.getByRole('button', { name: en.sendInvitation }) as HTMLButtonElement
    expect(send().disabled).toBe(true)
    const field = screen.getByLabelText(new RegExp(en.caretakerEmailLabel))
    fireEvent.change(field, { target: { value: 'MARIA@farm.com' } })
    expect(screen.getByText(t('emailAlreadyInvited', { email: 'MARIA@farm.com' }))).toBeTruthy()
    expect(send().disabled).toBe(true)
    fireEvent.change(field, { target: { value: 'juan@farm' } })
    expect(screen.getByText(en.invalidCaretakerEmail)).toBeTruthy()
    fireEvent.change(field, { target: { value: 'juan@farm.com' } })
    expect(send().disabled).toBe(false)
  })
})

describe('Add Record — recommendations for the clicked phase', () => {
  it('shows the recommendations for this slot; tapping one fills the name; planned ones say so', () => {
    withLanguage(
      <AuthContext.Provider value={{ user: { uid: 'owner-1' } } as unknown as AuthContextValue}>
      <AddEditVaxRecordModal
        mode="create"
        sowId="s1"
        breedingId="b1"
        type="sow"
        sowLabel="AYUNS"
        timingKey="30d-af"
        plannedNames={['Weaning']}
        awaitingFarrowing
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
      </AuthContext.Provider>,
    )
    const box = screen.getByTestId('slot-recommendations')
    expect(box.textContent).toContain(en.recommendedForSlot)
    expect((screen.getByTestId('slot-rec-Weaning') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByTestId('slot-rec-Deworming'))
    expect((screen.getByLabelText(new RegExp(en.recordNameLabel)) as HTMLInputElement).value).toBe('Deworming')
    expect((screen.getByRole('button', { name: en.save }) as HTMLButtonElement).disabled).toBe(false)
  })
})
