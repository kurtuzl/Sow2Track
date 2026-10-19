// Health shows Health Risk Assessment only; Vaccination, Medication &
// Practice has its own page (Vaccination & Care, /care).
// Same conventions as other component tests: vitest + @testing-library/react,
// the real LanguageContext `t`, and every data API mocked at the module
// boundary (no network/backend). MemoryRouter because the page uses
// useNavigate/useLocation.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SowConditionPage } from './SowConditionPage'
import { CarePage } from '../care/CarePage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as sowsApi from '../../lib/api/sows'
import * as breedingsApi from '../../lib/api/breedings'
import * as healthAssessmentsApi from '../../lib/api/healthAssessments'
import * as vaxApi from '../../lib/api/vaccinationRecords'
import * as tasksApi from '../../lib/api/tasks'
import * as caretakersApi from '../../lib/api/caretakers'

// The assessment form reads the signed-in user (for 'Assessed by').
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: null, profile: null }) }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return {
    ...actual,
    taskApi: {
      ...actual.taskApi,
      listCaretakerManagement: vi.fn(async () => []),
      list: vi.fn(async () => []),
      create: vi.fn(),
      update: vi.fn(),
    },
  }
})
vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return { ...actual, caretakerApi: { ...actual.caretakerApi, list: vi.fn(async () => []) } }
})
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/breedings')>()
  return { ...actual, breedingApi: { ...actual.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return { ...actual, healthAssessmentApi: { ...actual.healthAssessmentApi, list: vi.fn() } }
})
vi.mock('../../lib/api/vaccinationRecords', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/vaccinationRecords')>()
  return { ...actual, vaccinationRecordApi: { ...actual.vaccinationRecordApi, list: vi.fn() } }
})

function renderPage(entry: string | { pathname: string; state: unknown } = '/sow-condition') {
  const langValue = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <LanguageContext.Provider value={langValue}>
        <Routes>
          <Route path="/sow-condition" element={<SowConditionPage />} />
          <Route path="/care" element={<CarePage />} />
        </Routes>
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockReset().mockResolvedValue([])
  vi.mocked(breedingsApi.breedingApi.list).mockReset().mockResolvedValue([])
  vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockReset().mockResolvedValue([])
  vi.mocked(vaxApi.vaccinationRecordApi.list).mockReset().mockResolvedValue([])
})

afterEach(() => {
  cleanup()
})

describe('Health and Vaccination & Care are separate pages', () => {
  it('Health: the page is Health Risk Assessment only — no tab bar', async () => {
    renderPage()
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())

    expect(screen.getByRole('heading', { name: translations.en.healthPageTitle })).toBeTruthy()
    expect(screen.getByText(translations.en.dailyConditionMonitoring)).toBeTruthy()
    expect(screen.queryByRole('button', { name: translations.en.vaccinationMedicationTabLabel })).toBeNull()
    expect(vaxApi.vaccinationRecordApi.list).not.toHaveBeenCalled()
  })

  it('Vaccination & Care: its own page with the vaccination, medication & practice planner', async () => {
    renderPage('/care')
    expect(await screen.findByRole('heading', { name: translations.en.navCare })).toBeTruthy()
    expect(screen.getByText(translations.en.navCareSubtitle)).toBeTruthy()
    await waitFor(() => expect(vaxApi.vaccinationRecordApi.list).toHaveBeenCalled())
    // None of Health's risk filters here.
    expect(screen.queryByText(translations.en.needsAttentionFilter)).toBeNull()
  })

  it('an old link to the former Vaccination tab opens Vaccination & Care instead', async () => {
    renderPage({ pathname: '/sow-condition', state: { tab: 'vaccination', vaxSowId: 's1' } })
    expect(await screen.findByRole('heading', { name: translations.en.navCare })).toBeTruthy()
  })
})

describe('Health — "Do health check" from a task', () => {
  it('only her card with the green task banner; "Do health check" on her card opens the form', async () => {
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValueOnce([
      {
        id: 't1', title: 'Health check - AYUN', description: '', category: 'health-monitoring', action: 'health_assessment',
        sowId: 's1', dueDate: '2099-01-01', dueTime: '08:00', completed: false, assignedTo: 'c1', createdAt: '',
      },
    ] as never)
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'AYUN', breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo: 'c1', createdAt: '' },
    ] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      {
        id: 'b1',
        sowId: 's1',
        sowNumber: 'AYUN',
        breed: 'Landrace',
        breedingDate: '2026-08-01',
        gestationDays: 114,
        expectedFarrowingDate: '2026-11-23',
        pregnancyStatus: 'confirmed',
        completed: false,
        breedingAttempts: [],
        boarId: '',
        notes: '',
      },
    ] as never)
    renderPage({ pathname: '/sow-condition', state: { sowId: 's1', assessTaskId: 't1' } })
    const banner = await screen.findByTestId('task-banner')
    expect(banner.textContent).toContain('Task: Health check - AYUN')
    expect(banner.textContent).toContain(translations.en.healthTaskBannerHint)
    // The form waits for "Do health check" (not opened by itself).
    expect(screen.queryByText(translations.en.healthAssessmentTitle)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: translations.en.doAssessmentButton }))
    expect(await screen.findByText(translations.en.healthAssessmentTitle)).toBeTruthy()
  })
})

describe('Health — a caretaker task pending on the sow', () => {
  it('shows on the sow card; Assess opens the form ready to complete it', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'AYUN', breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo: 'c1', createdAt: '' },
    ] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      {
        id: 'b1', sowId: 's1', sowNumber: 'AYUN', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
        expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '',
      },
    ] as never)
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([
      {
        id: 't1', title: 'Health Assessment - AYUN', description: '', category: 'health-monitoring', sowId: 's1',
        dueDate: '2026-10-12', dueTime: '09:00', completed: false, completedAt: null, createdAt: '', assignedTo: 'c1',
        action: 'health_assessment',
      },
    ] as never)
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([{ id: 'c1', name: 'Kurtaker' }] as never)
    renderPage()

    // "Next check: Kurtaker · N days late (was due Oct 12, 2026) [Change]" —
    // the green box (given to a caretaker), red because it's past due.
    const value = await screen.findByTestId('sow-next-check-value-s1')
    expect(value.textContent).toMatch(/^Kurtaker · \d+ days? late \(was due Oct 12, 2026, \d{1,2}:\d{2} [AP]M\)$/)
    expect(screen.getByTestId('sow-next-check-s1').getAttribute('data-given')).toBe('caretaker')
    expect(screen.getByTestId('sow-next-check-s1').textContent).toContain("It's on Kurtaker's task list")
    expect(screen.getByTestId('plan-check-s1').textContent).toBe(translations.en.changeLink)
    fireEvent.click(screen.getByRole('button', { name: translations.en.startAssessment }))
    expect(await screen.findByRole('heading', { level: 2, name: translations.en.healthAssessmentTitle })).toBeTruthy()
  })
})

describe('Health — follow-up still missing', () => {
  const sow = (id: string, tagId: string) =>
    ({ id, tagId, breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo: null, createdAt: '' })
  const breeding = (id: string, sowId: string, sowNumber: string) => ({
    id, sowId, sowNumber, breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
    expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '',
  })
  const assessment = (id: string, breedingId: string, sowId: string, riskLevel: string, actionTaken: string) => ({
    id, breedingId, sowId, sowNumber: '', assessmentDate: '2026-10-10', gestationDay: 70, riskLevel,
    riskIndicators: [], recommendation: '', actionTaken, actionTakenBy: '', photos: [], notes: '',
    submittedBy: 'u', submittedByName: 'U', ownerId: 'u', createdAt: '',
  })

  it('Needs Attention with no Action Taken shows "No action recorded yet"; Normal or followed-up does not', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('s1', 'AYUN'), sow('s2', 'BELLA'), sow('s3', 'CORA')] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding('b1', 's1', 'AYUN'), breeding('b2', 's2', 'BELLA'), breeding('b3', 's3', 'CORA'),
    ] as never)
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([
      assessment('a1', 'b1', 's1', 'high', ''),
      assessment('a2', 'b2', 's2', 'low', ''),
      assessment('a3', 'b3', 's3', 'medium', 'Called the vet'),
    ] as never)
    renderPage()

    expect((await screen.findByTestId('sow-no-action-s1')).textContent).toBe(translations.en.noActionRecordedYet)
    expect(screen.queryByTestId('sow-no-action-s2')).toBeNull()
    expect(screen.queryByTestId('sow-no-action-s3')).toBeNull()
    // Every card says where the follow-up stands.
    expect(screen.getByTestId('sow-follow-up-s2').textContent).toContain(translations.en.noFollowUpNeeded)
    expect(screen.getByTestId('sow-follow-up-s3').textContent).toContain(translations.en.actionRecordedShort + 'Called the vet')
  })

  it('All stages first: whole-farm counts; each stage tab shows its red/amber counts; a count card filters', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow('s1', 'AYUN'), sow('s2', 'BELLA'), sow('s3', 'CORA'), sow('s4', 'DIDA')] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      breeding('b1', 's1', 'AYUN'), breeding('b2', 's2', 'BELLA'), breeding('b3', 's3', 'CORA'),
    ] as never)
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([
      assessment('a1', 'b1', 's1', 'high', ''),
      assessment('a2', 'b2', 's2', 'low', ''),
      assessment('a3', 'b3', 's3', 'medium', 'Called the vet'),
    ] as never)
    renderPage()
    // "All" is open: the whole farm (DIDA is Open, never bred).
    const all = await screen.findByTestId('health-stage-all')
    expect(all.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('health-count-high').textContent).toContain('1')
    expect(screen.getByTestId('health-count-medium').textContent).toContain('1')
    expect(screen.getByTestId('health-count-low').textContent).toContain('1')
    expect(screen.getByTestId('health-count-none').textContent).toContain('1')
    // In Gestation's tab shows its 1 attention + 1 monitoring without opening it.
    expect(screen.getByTestId('health-stage-gestation-attention').textContent).toBe('1')
    expect(screen.getByTestId('health-stage-gestation-monitoring').textContent).toBe('1')
    // Every card has its signs row in the same place: Normal says so; never checked says so.
    expect(screen.getByTestId('health-signs-s2').textContent).toBe(translations.en.noWarningSigns)
    expect(screen.getByTestId('health-signs-s4').textContent).toBe(translations.en.notAssessedYet)
    // Only one check this cycle each: no timeline yet (it starts at two).
    expect(screen.queryByTestId('health-timeline-s1')).toBeNull()
    // Tap a count card: only those sows.
    fireEvent.click(screen.getByTestId('health-count-high'))
    expect(screen.queryByTestId('health-stage-line-s2')).toBeNull()
    expect(screen.getByTestId('health-stage-line-s1')).toBeTruthy()
  })
})

describe("Health — the Owner's own recheck", () => {
  it("the Owner's own pending Health Assessment task shows on the sow and is carried by Assess", async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'AYUN', breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo: null, createdAt: '' },
    ] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      {
        id: 'b1', sowId: 's1', sowNumber: 'AYUN', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
        expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '',
      },
    ] as never)
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([])
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([])
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      {
        id: 'rc', title: 'Health Assessment Recheck - AYUN', description: '', category: 'health-monitoring', sowId: 's1',
        dueDate: '2099-10-15', dueTime: '08:00', completed: false, completedAt: null, createdAt: '', assignedTo: null,
        action: 'health_assessment',
      },
      // An ordinary Owner task is not a pending assessment.
      {
        id: 'x', title: 'Clean pen', description: '', category: 'cleaning', sowId: 's1',
        dueDate: '2099-10-15', dueTime: '08:00', completed: false, completedAt: null, createdAt: '', assignedTo: null,
        action: null,
      },
    ] as never)
    renderPage()
    const value = await screen.findByTestId('sow-next-check-value-s1')
    expect(value.textContent).toBe('Oct 15, 2099, 8:00 AM · You')
  })
})

describe('Health — every stage', () => {
  it('an Open (never-bred) sow is listed under "Open & waiting" and can be assessed; an archived one is not listed', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'AYUN', breed: 'Landrace', weight: '', status: 'Open', notes: '', archived: false, assignedTo: null, createdAt: '' },
      { id: 's2', tagId: 'OLD', breed: 'Landrace', weight: '', status: 'Open', notes: '', archived: true, assignedTo: null, createdAt: '' },
    ] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([])
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([])
    renderPage()
    const other = await screen.findByTestId('health-stage-other')
    expect(other.textContent).toContain(translations.en.otherStagesTab)
    expect(other.textContent).toContain('(1)')
    fireEvent.click(other)
    expect(screen.getByTestId('health-stage-line-s1').textContent).toContain(translations.en.stageOpen)
    expect(screen.queryByTestId('health-card-s2')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: translations.en.startAssessment }))
    expect(await screen.findByText(translations.en.secEatingEnergy)).toBeTruthy()
    expect(screen.queryByTestId('q-pregnancySigns')).toBeNull()
  })

  it('Not in Gestation: "Waiting for pregnancy check" first, then "Open" (incl. Needs rebreeding); waiting gets "After breeding"', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'CORA', breed: 'Landrace', weight: '', status: 'Open', notes: '', archived: false, assignedTo: null, createdAt: '' },
      { id: 's2', tagId: 'BELLA', breed: 'Landrace', weight: '', status: 'Bred', notes: '', archived: false, assignedTo: null, createdAt: '' },
      { id: 's3', tagId: 'DORA', breed: 'Landrace', weight: '', status: 'Bred', notes: '', archived: false, assignedTo: null, createdAt: '' },
    ] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      {
        id: 'b2', sowId: 's2', sowNumber: 'BELLA', breed: 'Landrace', breedingDate: '2026-10-05', gestationDays: 114,
        expectedFarrowingDate: '2027-01-27', pregnancyStatus: 'pending', completed: false, breedingAttempts: [], boarId: '', notes: '',
      },
      {
        id: 'b3', sowId: 's3', sowNumber: 'DORA', breed: 'Landrace', breedingDate: '2026-09-01', gestationDays: 114,
        expectedFarrowingDate: '2026-12-24', pregnancyStatus: 'unsuccessful', completed: false, breedingAttempts: [], boarId: '', notes: '',
      },
    ] as never)
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([])
    renderPage()
    fireEvent.click(await screen.findByTestId('health-stage-other'))
    const waiting = screen.getByTestId('health-group-waiting')
    const open = screen.getByTestId('health-group-open')
    expect(waiting.textContent).toContain(translations.en.groupWaitingCheck)
    expect(waiting.textContent).toContain('(1)')
    expect(open.textContent).toContain('(2)')
    // The check said "not pregnant": Open, labelled Needs rebreeding.
    expect(screen.getByTestId('health-stage-line-s3').textContent).toContain(translations.en.stageNeedsRebreeding)
    const order = [waiting, screen.getByTestId('health-card-s2'), open, screen.getByTestId('health-card-s1')]
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    const startButtons = screen.getAllByRole('button', { name: translations.en.startAssessment })
    fireEvent.click(startButtons[0])
    expect(await screen.findByText(translations.en.secAfterBreeding)).toBeTruthy()
    expect(screen.getByTestId('q-pregnancySigns').textContent).toContain(translations.en.qVulvaDischarge)
    expect(screen.queryByText(translations.en.optVulvaBleeding)).toBeNull()
  })
})

describe('Health — "Next check" on a sow card: Plan check / Change', () => {
  const pregnant = (id: string, tag: string, assignedTo: string | null) => ({
    sow: { id, tagId: tag, breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo, createdAt: '' },
    breeding: {
      id: `b-${id}`, sowId: id, sowNumber: tag, breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114,
      expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '',
    },
  })
  beforeEach(() => {
    vi.mocked(tasksApi.taskApi.create).mockReset().mockResolvedValue({} as never)
    vi.mocked(tasksApi.taskApi.update).mockReset().mockResolvedValue({} as never)
  })

  it('not planned: "Plan check" — Me by default, or any caretaker', async () => {
    const a = pregnant('s1', 'AYUN', 'c1')
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([a.sow] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([a.breeding] as never)
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([{ id: 'c1', name: 'Kurtaker', status: 'active' }] as never)
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([])
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([])
    renderPage()

    expect((await screen.findByTestId('sow-next-check-value-s1')).textContent).toBe(translations.en.nextCheckNotPlanned)
    // No more "Assign" button.
    expect(screen.queryByTestId('assign-health-s1')).toBeNull()
    fireEvent.click(screen.getByTestId('plan-check-s1'))
    expect(await screen.findByTestId('plan-check-form')).toBeTruthy()
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByTestId('who-c1'))
    fireEvent.click(screen.getByTestId('plan-check-save'))
    await waitFor(() =>
      expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Health Assessment - AYUN',
          category: 'health-monitoring',
          action: 'health_assessment',
          sowId: 's1',
          assignedTo: 'c1',
        }),
      ),
    )
  })

  it('no caretakers on the farm: only Me', async () => {
    const b = pregnant('s2', 'BELLA', null)
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([b.sow] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([b.breeding] as never)
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([])
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([])
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([])
    renderPage()
    fireEvent.click(await screen.findByTestId('plan-check-s2'))
    expect(await screen.findByTestId('plan-check-form')).toBeTruthy()
    expect(screen.getAllByRole('radio').length).toBe(1)
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
  })

  it('planned: "Change" moves it to a caretaker', async () => {
    const a = pregnant('s1', 'AYUN', 'c1')
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([a.sow] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([a.breeding] as never)
    vi.mocked(caretakersApi.caretakerApi.list).mockResolvedValue([{ id: 'c1', name: 'Kurtaker', status: 'active' }] as never)
    vi.mocked(tasksApi.taskApi.listCaretakerManagement).mockResolvedValue([])
    vi.mocked(tasksApi.taskApi.list).mockResolvedValue([
      {
        id: 'mine', title: 'Health Assessment - AYUN', description: '', category: 'health-monitoring', sowId: 's1',
        dueDate: '2099-01-05', dueTime: '08:00', completed: false, completedAt: null, createdAt: '', assignedTo: null,
        action: 'health_assessment',
      },
    ] as never)
    renderPage()
    expect((await screen.findByTestId('sow-next-check-value-s1')).textContent).toBe('Jan 5, 2099, 8:00 AM · You')
    fireEvent.click(screen.getByTestId('plan-check-s1'))
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByTestId('who-c1'))
    fireEvent.click(screen.getByTestId('plan-check-save'))
    await waitFor(() =>
      expect(tasksApi.taskApi.update).toHaveBeenCalledWith('mine', { dueDate: '2099-01-05', dueTime: '08:00', assignedTo: 'c1' }),
    )
    expect(tasksApi.taskApi.create).not.toHaveBeenCalled()
  })
})

describe('Health — her checks this cycle', () => {
  it('shows a dot per check this cycle, oldest → newest, coloured by result', async () => {
    const sow = { id: 's1', tagId: 'AYUN', breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo: null, createdAt: '' }
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      { id: 'b1', sowId: 's1', sowNumber: 'AYUN', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114, expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '' },
    ] as never)
    const check = (id: string, date: string, riskLevel: string) => ({
      id, breedingId: 'b1', sowId: 's1', sowNumber: 'AYUN', assessmentDate: date, gestationDay: 60, riskLevel,
      riskIndicators: [], recommendation: '', actionTaken: '', actionTakenBy: '', photos: [], notes: '',
      submittedBy: 'u', submittedByName: 'U', ownerId: 'u', createdAt: '',
    })
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([
      check('a3', '2026-10-12', 'low'),
      check('a1', '2026-10-01', 'high'),
      check('a2', '2026-10-06', 'medium'),
    ] as never)
    renderPage()
    const timeline = await screen.findByTestId('health-timeline-s1')
    const dots = [...timeline.querySelectorAll('[data-testid="health-timeline-dot"]')]
    expect(dots.map((d) => d.getAttribute('data-risk'))).toEqual(['high', 'medium', 'low'])
  })
})

describe('Health — the signs on a card', () => {
  it('one line (count + first two + "+N more"); "See all" lists every sign', async () => {
    const sow = { id: 's1', tagId: 'AYUN', breed: 'Landrace', weight: '', status: 'In Gestation', notes: '', archived: false, assignedTo: null, createdAt: '' }
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([sow] as never)
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([
      { id: 'b1', sowId: 's1', sowNumber: 'AYUN', breed: 'Landrace', breedingDate: '2026-08-01', gestationDays: 114, expectedFarrowingDate: '2026-11-23', pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [], boarId: '', notes: '' },
    ] as never)
    vi.mocked(healthAssessmentsApi.healthAssessmentApi.list).mockResolvedValue([
      {
        id: 'a1', breedingId: 'b1', sowId: 's1', sowNumber: 'AYUN', assessmentDate: '2026-10-12', gestationDay: 60, riskLevel: 'high',
        riskIndicators: ['Not eating', 'Limping', 'Thin', 'Restless'], recommendation: '', actionTaken: '', actionTakenBy: '',
        photos: [], notes: '', submittedBy: 'u', submittedByName: 'U', ownerId: 'u', createdAt: '',
      },
    ] as never)
    renderPage()
    const line = await screen.findByTestId('health-signs-s1')
    expect(line.textContent).toContain('4 signs:')
    expect(line.textContent).toContain('Not eating · Limping · +2 more')
    expect(line.textContent).not.toContain('Restless')
    fireEvent.click(screen.getByTestId('health-signs-all-s1'))
    const modal = screen.getByTestId('health-signs-modal')
    for (const s of ['Not eating', 'Limping', 'Thin', 'Restless']) expect(modal.textContent).toContain(s)
  })
})

describe('Vaccination & Care opened from a task: just her', () => {
  it('"Back to Tasks" and the green "View all sows" button; no sow picker', async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([
      { id: 's1', tagId: 'AUG 31', breed: 'Landrace', weight: '', status: 'Open', notes: '', previousGestationDays: null, createdAt: '' },
    ])
    renderPage({ pathname: '/care', state: { vaxSowId: 's1', highlightRecordId: 'v1', backToWorkId: 'plan-v1' } })
    expect(await screen.findByTestId('care-back-to-tasks')).toBeTruthy()
    expect(screen.queryByTestId('care-back-to-gestation')).toBeNull()
    const viewAll = screen.getByTestId('care-view-all')
    expect(viewAll.textContent).toContain(translations.en.careViewAllSows)
    expect(viewAll.className).toContain('border-emerald-300')
  })
})
