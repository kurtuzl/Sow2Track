// Correcting a recorded farrowing (e.g. a caretaker's mistake): Edit on any
// farrowed cycle; Remove only on her latest one (bred again since: it stays).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SowDetailsPage } from './SowDetailsPage'
import { LanguageContext } from '../../context/language-context'
import { AuthContext, type AuthContextValue } from '../../context/auth-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import * as assessmentsApi from '../../lib/api/healthAssessments'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import * as checksApi from '../../lib/api/pregnancyChecks'
import type { Breeding, Sow } from '../../lib/types'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn(), deleteFarrowing: vi.fn(), remove: vi.fn() } }
})
vi.mock('../../lib/api/sows', async (o) => {
  const a = await o<typeof import('../../lib/api/sows')>()
  return { ...a, sowApi: { ...a.sowApi, get: vi.fn(), remove: vi.fn(), deleteImpact: vi.fn(), update: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (o) => {
  const a = await o<typeof import('../../lib/api/boars')>()
  return { ...a, boarApi: { ...a.boarApi, list: vi.fn() } }
})
vi.mock('../../lib/api/healthAssessments', async (o) => {
  const a = await o<typeof import('../../lib/api/healthAssessments')>()
  return { ...a, healthAssessmentApi: { ...a.healthAssessmentApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (o) => {
  const a = await o<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...a, vaccinationRecordApi: { ...a.vaccinationRecordApi, list: vi.fn() } }
})
vi.mock('../../lib/api/pregnancyChecks', async (o) => {
  const a = await o<typeof import('../../lib/api/pregnancyChecks')>()
  return { ...a, pregnancyCheckApi: { ...a.pregnancyCheckApi, list: vi.fn() } }
})

const en = translations.en
const SOW = { id: 's1', tagId: 'BELLA', breed: 'Landrace', status: 'Lactating', archived: false } as unknown as Sow
const farrowed = (id: string, bred: string, farrowed: string): Breeding =>
  ({
    id, sowId: 's1', sowNumber: 'BELLA', breed: 'Landrace', breedingDate: bred, gestationDays: 114,
    expectedFarrowingDate: farrowed, boarId: '', notes: '', pregnancyStatus: 'confirmed',
    breedingAttempts: [], completed: true, farrowingDate: farrowed, totalBorn: 12, bornAlive: 11,
    stillborn: 1, mummified: 0, createdAt: bred,
  }) as Breeding

function renderPage() {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter initialEntries={['/sows/s1']}>
      <AuthContext.Provider value={{ user: { uid: 'owner-1' } } as unknown as AuthContextValue}>
        <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
          <Routes>
            <Route path="/sows/:id" element={<SowDetailsPage />} />
          </Routes>
        </LanguageContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.get).mockResolvedValue(SOW)
  vi.mocked(boarsApi.boarApi.list).mockResolvedValue([])
  vi.mocked(assessmentsApi.healthAssessmentApi.list).mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockResolvedValue([])
  vi.mocked(checksApi.pregnancyCheckApi.list).mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.deleteFarrowing).mockReset()
})
afterEach(cleanup)

// Archive sits in the header's ⋮; a cycle's Edit farrowing / Delete cycle in
// its own ⋮ (older cycles fold to one line: tap to open).
const openArchive = async () => {
  fireEvent.click(await screen.findByRole('button', { name: en.moreActions }))
  fireEvent.click(screen.getByTestId('archive-sow-menu-item'))
}
const openCycleMenu = async (id: string) => {
  const line = screen.queryByTestId(`cycle-line-${id}`)
  if (line) fireEvent.click(line)
  fireEvent.click(await screen.findByTestId(`cycle-menu-${id}`))
}

describe('Sow details — correcting a farrowing record', () => {
  it('"Edit farrowing" in every farrowed cycle ⋮ menu; Remove sits inside the form, latest cycle only', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      farrowed('old', '2025-01-01', '2025-04-25'),
      farrowed('new', '2026-05-01', '2026-08-23'),
    ])
    renderPage()
    // Her latest cycle open, the older one a single line.
    expect(await screen.findByTestId('cycle-line-old')).toBeTruthy()
    await openCycleMenu('new')
    expect(screen.getByTestId('edit-farrowing-new').textContent).toContain(en.editFarrowingShort)
    // No loud buttons in her history.
    expect(screen.queryByText(en.removeFarrowingRecord)).toBeNull()
    fireEvent.click(screen.getByTestId('cycle-menu-new'))

    await openCycleMenu('old')
    fireEvent.click(screen.getByTestId('edit-farrowing-old'))
    expect(screen.queryByTestId('remove-farrowing-link')).toBeNull() // bred again since
    fireEvent.click(screen.getByRole('button', { name: /close/i }))

    await openCycleMenu('new')
    fireEvent.click(screen.getByTestId('edit-farrowing-new'))
    expect(screen.getByTestId('remove-farrowing-link').textContent).toBe(en.fixFarrowingLink)
  })

  it('Fixing asks what happened — bred long ago, so no "wrong sow" choice — then removes it', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([farrowed('new', '2026-05-01', '2026-08-23')])
    vi.mocked(breedingsApi.breedingApi.deleteFarrowing).mockResolvedValue(farrowed('new', '2026-05-01', '2026-08-23'))
    renderPage()
    await openCycleMenu('new')
    fireEvent.click(screen.getByTestId('edit-farrowing-new'))
    fireEvent.click(screen.getByTestId('remove-farrowing-link'))
    const dialog = screen.getByTestId('remove-farrowing-confirm')
    // Bred May 1: far past Day 125 — she can't still be pregnant, so the choice isn't shown.
    expect(within(dialog).queryByTestId('remove-farrowing-still-pregnant')).toBeNull()
    expect(within(dialog).getByTestId('remove-farrowing-record')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: en.fixRemoveRecord }))
    await waitFor(() =>
      expect(breedingsApi.breedingApi.deleteFarrowing).toHaveBeenCalledWith('new', expect.objectContaining({ outcome: 'not-farrowed' })),
    )
  })
})

describe('Sow details — archiving a pregnant sow', () => {
  const active = (status: Breeding['pregnancyStatus']): Breeding =>
    ({
      id: 'cur', sowId: 's1', sowNumber: 'BELLA', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
      expectedFarrowingDate: '2026-11-23', boarId: '', notes: '', pregnancyStatus: status,
      breedingAttempts: [], completed: false, createdAt: '2026-08-01',
    }) as Breeding

  it('⋮ by stage: Pregnancy lost? when pregnant, Record weaning when nursing, neither while waiting for her check', async () => {
    const openMenu = async () => fireEvent.click(await screen.findByRole('button', { name: en.moreActions }))
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([active('confirmed')])
    renderPage()
    await openMenu()
    fireEvent.click(screen.getByTestId('pregnancy-lost-menu-item'))
    expect(screen.getByText(formatTranslation(en.pregnancyLostTitle, { sow: 'BELLA' }))).toBeTruthy()
    expect(screen.queryByTestId('record-weaning-menu-item')).toBeNull()
    cleanup()

    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([active('pending')])
    renderPage()
    await openMenu()
    expect(screen.queryByTestId('pregnancy-lost-menu-item')).toBeNull()
    expect(screen.queryByTestId('record-weaning-menu-item')).toBeNull()
    cleanup()

    const born = addDaysToDate(getTodayString(), -10)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([farrowed('n1', addDaysToDate(born, -114), born)])
    renderPage()
    await openMenu()
    expect(screen.queryByTestId('pregnancy-lost-menu-item')).toBeNull()
    fireEvent.click(screen.getByTestId('record-weaning-menu-item'))
    expect(screen.getByText(en.litterEndQuestion)).toBeTruthy()
  })

  it('pregnant: Archive warns that it ends her pregnancy', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([active('confirmed')])
    renderPage()
    await openArchive()
    expect(screen.getByTestId('archive-pregnant-warning').textContent).toMatch(/^BELLA is pregnant \(Day \d+\)\. Archiving ends this pregnancy/)
  })

  it('asks "Why is she leaving?" — Archive waits for an answer, then saves it', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
    vi.mocked(sowsApi.sowApi.update).mockResolvedValue({ ...SOW, archived: true, archiveReason: 'sold' } as Sow)
    renderPage()
    await openArchive()
    expect(screen.getByText(en.archiveWhyTitle)).toBeTruthy()
    const archive = screen.getByTestId('archive-confirm') as HTMLButtonElement
    expect(archive.disabled).toBe(true)
    fireEvent.click(screen.getByTestId('archive-reason-sold'))
    expect(screen.getByTestId('archive-reason-sold').getAttribute('aria-pressed')).toBe('true')
    expect(archive.disabled).toBe(false)
    fireEvent.click(archive)
    await waitFor(() =>
      expect(sowsApi.sowApi.update).toHaveBeenCalledWith('s1', { archived: true, archiveReason: 'sold', leftOn: getTodayString() }),
    )
  })

  it('Died: asks when (today by default), what happened and a note — all saved', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
    vi.mocked(sowsApi.sowApi.update).mockResolvedValue({ ...SOW, archived: true, archiveReason: 'died' } as Sow)
    renderPage()
    await openArchive()
    expect(screen.queryByTestId('archive-left-on')).toBeNull()
    fireEvent.click(screen.getByTestId('archive-reason-died'))
    expect(within(screen.getByTestId('archive-left-on')).getByText(en.archiveWhenDied)).toBeTruthy()
    expect(screen.getByText(en.archiveWhyDiedTitle)).toBeTruthy()
    fireEvent.click(screen.getByTestId('archive-why-sick'))
    expect(screen.getByTestId('archive-why-sick').getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(screen.getByTestId('archive-note'), { target: { value: ' Found weak ' } })
    fireEvent.click(screen.getByTestId('archive-confirm'))
    await waitFor(() =>
      expect(sowsApi.sowApi.update).toHaveBeenCalledWith('s1', {
        archived: true,
        archiveReason: 'died',
        leftOn: getTodayString(),
        archiveWhy: 'sick',
        archiveNote: 'Found weak',
      }),
    )
  })

  it('What happened → Other: Archive waits for what happened, typed', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
    vi.mocked(sowsApi.sowApi.update).mockResolvedValue({ ...SOW, archived: true, archiveReason: 'died' } as Sow)
    renderPage()
    await openArchive()
    fireEvent.click(screen.getByTestId('archive-reason-died'))
    fireEvent.click(screen.getByTestId('archive-why-other'))
    expect(screen.getByText(en.archiveWhyOtherLabel)).toBeTruthy()
    const archive = screen.getByTestId('archive-confirm') as HTMLButtonElement
    expect(archive.disabled).toBe(true)
    fireEvent.change(screen.getByTestId('archive-note'), { target: { value: 'Bitten by a dog' } })
    expect(archive.disabled).toBe(false)
    fireEvent.click(archive)
    await waitFor(() =>
      expect(sowsApi.sowApi.update).toHaveBeenCalledWith('s1', expect.objectContaining({ archiveWhy: 'other', archiveNote: 'Bitten by a dog' })),
    )
  })

  it('Sold: the date and a note, no "what happened" choices', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
    renderPage()
    await openArchive()
    fireEvent.click(screen.getByTestId('archive-reason-sold'))
    expect(screen.getByText(en.archiveWhenSold)).toBeTruthy()
    expect(screen.queryByTestId('archive-why')).toBeNull()
    expect((screen.getByTestId('archive-note') as HTMLInputElement).placeholder).toBe(en.archiveNotePlaceholderSold)
  })

  it('waiting for her check: says it ends the breeding; not bred: no warning', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([active('pending')])
    renderPage()
    await openArchive()
    expect(screen.getByTestId('archive-pregnant-warning').textContent).toBe(
      formatTranslation(en.archivePendingWarning, { sow: 'BELLA' }),
    )
    cleanup()

    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
    renderPage()
    await openArchive()
    expect(screen.queryByTestId('archive-pregnant-warning')).toBeNull()
  })
})

describe('Sow details — ⋮ → Delete Sow', () => {
  const NONE = { breedings: 0, farrowings: 0, healthChecks: 0, careRecords: 0, heatChecks: 0, openTasks: 0 }
  const openDelete = async () => {
    fireEvent.click(await screen.findByRole('button', { name: en.moreActions }))
    fireEvent.click(screen.getByTestId('delete-sow-menu-item'))
  }
  const typeCode = () => {
    const code = screen.getByTestId('delete-code').textContent ?? ''
    fireEvent.change(screen.getByPlaceholderText(en.enterCodePlaceholder), { target: { value: code.toLowerCase() } })
  }
  beforeEach(() => {
    vi.mocked(sowsApi.sowApi.remove).mockReset().mockResolvedValue(undefined)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
  })

  it('no records (added by mistake): a simple "Are you sure?" — no code', async () => {
    vi.mocked(sowsApi.sowApi.deleteImpact).mockResolvedValue(NONE)
    renderPage()
    await openDelete()
    expect(await screen.findByText(en.deleteSowTitle)).toBeTruthy()
    expect(screen.queryByTestId('delete-with-code')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: en.delete }))
    await waitFor(() => expect(sowsApi.sowApi.remove).toHaveBeenCalledWith('s1'))
  })

  it('with records: lists what will be erased; Delete works only after typing the code', async () => {
    vi.mocked(sowsApi.sowApi.deleteImpact).mockResolvedValue({
      breedings: 10, farrowings: 9, healthChecks: 4, careRecords: 12, heatChecks: 3, openTasks: 2,
    })
    renderPage()
    await openDelete()
    const dialog = await screen.findByTestId('delete-with-code')
    expect(within(dialog).getByText(formatTranslation(en.deleteSowAllTitle, { tag: 'BELLA' }))).toBeTruthy()
    expect([...screen.getByTestId('delete-items').querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Breedings: 10 (9 farrowed)',
      'Heat checks: 3',
      'Health checks: 4',
      'Care records: 12',
    ])
    // Her caretaker's open tasks are said too.
    expect(screen.getAllByTestId('delete-note').map((n) => n.textContent)).toContain(
      formatTranslation(en.deleteCaretakerTasksNote, { n: 2 }),
    )
    expect(screen.getByTestId('archive-instead')).toBeTruthy()

    const confirm = screen.getByTestId('delete-with-code-confirm') as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText(en.enterCodePlaceholder), { target: { value: 'WRONG1' } })
    expect(confirm.disabled).toBe(true)
    typeCode()
    expect(confirm.disabled).toBe(false)
    fireEvent.click(confirm)
    await waitFor(() => expect(sowsApi.sowApi.remove).toHaveBeenCalledWith('s1', { withRecords: true }))
  })

  it('pregnant: says her farrowing reminders and planned care will stop', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      {
        id: 'cur', sowId: 's1', sowNumber: 'BELLA', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
        expectedFarrowingDate: '2026-11-23', boarId: '', notes: '', pregnancyStatus: 'confirmed',
        breedingAttempts: [], completed: false, createdAt: '2026-08-01',
      } as Breeding,
    ])
    vi.mocked(sowsApi.sowApi.deleteImpact).mockResolvedValue({ ...NONE, breedings: 1 })
    renderPage()
    await openDelete()
    await screen.findByTestId('delete-with-code')
    expect(screen.getAllByTestId('delete-note')[0].textContent).toMatch(/^She's pregnant \(Day \d+\)\./)
  })

  it('Archive instead: closes the warning and opens Archive', async () => {
    vi.mocked(sowsApi.sowApi.deleteImpact).mockResolvedValue({ ...NONE, breedings: 2, farrowings: 2 })
    renderPage()
    await openDelete()
    fireEvent.click(await screen.findByTestId('archive-instead'))
    expect(screen.queryByTestId('delete-with-code')).toBeNull()
    expect(screen.getByText(en.archiveSowTitle)).toBeTruthy()
  })
})

describe('Sow details — Delete cycle (in every cycle ⋮ menu)', () => {
  it('shows what the cycle holds; needs the code; deletes it with its records', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      farrowed('old', '2025-01-01', '2025-04-25'),
      farrowed('new', '2026-05-01', '2026-08-23'),
    ])
    vi.mocked(breedingsApi.breedingApi.remove).mockReset().mockResolvedValue(undefined)
    renderPage()
    await openCycleMenu('new')
    expect(screen.getByTestId('delete-cycle-new').textContent).toContain(en.deleteCycleButton)
    fireEvent.click(screen.getByTestId('cycle-menu-new'))

    await openCycleMenu('old')
    fireEvent.click(screen.getByTestId('delete-cycle-old'))
    const dialog = screen.getByTestId('delete-with-code')
    expect(within(dialog).getByText(formatTranslation(en.deleteCycleTitle, { n: 1 }))).toBeTruthy()
    expect([...screen.getByTestId('delete-items').querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      en.deleteLineBreeding,
      'Farrowing: Apr 25, 2025 (12 born)',
    ])
    expect(screen.queryByTestId('archive-instead')).toBeNull()
    const confirm = screen.getByTestId('delete-with-code-confirm') as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText(en.enterCodePlaceholder), {
      target: { value: screen.getByTestId('delete-code').textContent },
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(breedingsApi.breedingApi.remove).toHaveBeenCalledWith('old', { withRecords: true }))
  })
})
