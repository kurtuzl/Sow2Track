// Owner Create Task — Related Sows are split into "Assigned Sows" / "Not
// Assigned Sows" with each sow's caretaker assignment shown. For Health
// Monitoring, only the selected caretaker's sows can be selected (caretakers
// can only assess their own assigned sows) — at any stage, Open included;
// other categories keep the free selection.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { CreateTaskModal } from './CreateTaskModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as tasksApi from '../../lib/api/tasks'
import type { Caretaker, Sow, SowStatus, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/tasks')>()
  return { ...actual, taskApi: { ...actual.taskApi, create: vi.fn() } }
})

const caretaker = (id: string, name: string): Caretaker => ({
  id,
  farmId: 'farm-1',
  ownerId: 'owner-1',
  email: `${id}@farm.com`,
  name,
  status: 'active',
  leaveRequest: null,
  invitedAt: null,
  joinedAt: null,
  createdAt: null,
})
const MARIA = caretaker('c1', 'Maria Santos')
const JUAN = caretaker('c2', 'Juan Cruz')

const sow = (id: string, tagId: string, assignedTo: string | null, status: SowStatus = 'In Gestation'): Sow => ({
  id,
  tagId,
  breed: 'Landrace',
  weight: '150kg',
  status,
  notes: '',
  previousGestationDays: null,
  archived: false,
  assignedTo,
  createdAt: '2026-01-01T00:00:00.000Z',
})
const AYUN = sow('s1', 'AYUN', 'c1') // Maria's
const BELLA = sow('s2', 'BELLA', 'c2') // Juan's
const CORA = sow('s3', 'CORA', null) // nobody's
const DORA = sow('s4', 'DORA', 'c1', 'Open') // Maria's, but Open

const en = translations.en

function renderModal() {
  const lang = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  render(
    <LanguageContext.Provider value={lang}>
      <CreateTaskModal sows={[AYUN, BELLA, CORA, DORA]} caretakers={[MARIA, JUAN]} onClose={vi.fn()} onCreated={vi.fn()} />
    </LanguageContext.Provider>,
  )
}

const openSows = () => fireEvent.click(screen.getByText(en.selectSowsPlaceholder))
const option = (id: string) => screen.getByTestId(`sow-option-${id}`) as HTMLButtonElement
const setCategory = (value: string) => fireEvent.change(screen.getByLabelText(en.categoryLabel), { target: { value } })
const assignTo = (value: string) => fireEvent.click(screen.getByTestId(`who-${value || 'me'}`))

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.create).mockReset().mockResolvedValue({ id: 't1' } as Task)
})
afterEach(() => cleanup())

describe('CreateTaskModal — Related Sows sections', () => {
  it('lists Assigned Sows and Not Assigned Sows, each sow with its assignment status', () => {
    renderModal()
    openSows()
    const assigned = screen.getByTestId('sow-section-assigned')
    const notAssigned = screen.getByTestId('sow-section-not-assigned')
    expect(assigned.textContent).toBe(`${en.assignedSowsLabel} (3)`)
    expect(notAssigned.textContent).toBe(`${en.notAssignedSowsLabel} (1)`)

    expect(within(option('s1')).getByText('Assigned to Maria Santos')).toBeTruthy()
    expect(within(option('s2')).getByText('Assigned to Juan Cruz')).toBeTruthy()
    expect(within(option('s3')).getByText(en.sowNotAssignedBadge)).toBeTruthy()
    // Order: both assigned sows come before the not-assigned section.
    expect(assigned.compareDocumentPosition(option('s2')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(notAssigned.compareDocumentPosition(option('s3')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('other categories keep the free selection — any sow, assigned or not', () => {
    renderModal()
    setCategory('cleaning')
    assignTo('c1')
    openSows()
    expect(screen.queryByTestId('health-sow-restriction')).toBeNull()
    for (const id of ['s1', 's2', 's3', 's4']) expect(option(id).disabled).toBe(false)
    expect(screen.queryByTestId('sow-section-assigned-open')).toBeNull() // no gestation split
    fireEvent.click(option('s2'))
    fireEvent.click(option('s3'))
    expect(screen.getByText(formatTranslation(en.sowsSelectedCountMany, { n: 2 }))).toBeTruthy()
  })
})

describe('CreateTaskModal — Health Monitoring restriction', () => {
  it("only the selected caretaker's sows are selectable; the others say why", () => {
    renderModal()
    setCategory('health-monitoring')
    assignTo('c1')
    openSows()

    const note = screen.getByTestId('health-sow-restriction').textContent
    expect(note).toContain('Maria Santos')
    expect(option('s1').disabled).toBe(false)
    expect(option('s2').disabled).toBe(true)
    expect(option('s3').disabled).toBe(true)
    // Open sows can be assessed too now.
    expect(option('s4').disabled).toBe(false)
    expect(within(option('s2')).getByText('Not assigned to Maria Santos')).toBeTruthy()
    expect(within(option('s3')).getByText('Not assigned to Maria Santos')).toBeTruthy()

    fireEvent.click(option('s2')) // ignored
    fireEvent.click(screen.getByRole('button', { name: en.selectAll }))
    expect(screen.getByText(formatTranslation(en.sowsSelectedCountMany, { n: 2 }))).toBeTruthy() // AYUN + DORA
  })

  it('switching to Health Monitoring drops sows that are no longer allowed', () => {
    renderModal()
    assignTo('c1')
    openSows()
    fireEvent.click(option('s1'))
    fireEvent.click(option('s2'))
    expect(screen.getByText(formatTranslation(en.sowsSelectedCountMany, { n: 2 }))).toBeTruthy()

    setCategory('health-monitoring')
    expect(screen.getByText(formatTranslation(en.sowsSelectedCountOne, { n: 1 }))).toBeTruthy()
    expect(option('s2').disabled).toBe(true)
  })

  it('changing the caretaker re-applies the restriction to the new caretaker', () => {
    renderModal()
    setCategory('health-monitoring')
    assignTo('c1')
    openSows()
    fireEvent.click(option('s1'))
    assignTo('c2')
    expect(screen.getByText(en.selectSowsPlaceholder)).toBeTruthy() // AYUN dropped
    expect(option('s1').disabled).toBe(true)
    expect(option('s2').disabled).toBe(false)
  })

  it('creates the task only for the allowed sow', async () => {
    renderModal()
    setCategory('health-monitoring')
    assignTo('c1')
    // No title box: the name is automatic ("Health Assessment - AYUN").
    expect(screen.queryByLabelText(/Task Title/i)).toBeNull()
    openSows()
    fireEvent.click(option('s1'))
    expect(screen.getByTestId('auto-task-name').textContent).toContain('Health Assessment - AYUN')
    fireEvent.click(screen.getByRole('button', { name: en.createTask }))
    await waitFor(() => expect(tasksApi.taskApi.create).toHaveBeenCalledTimes(1))
    expect(tasksApi.taskApi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sowId: 's1',
        assignedTo: 'c1',
        category: 'health-monitoring',
        title: 'Health Assessment - AYUN',
      }),
    )
  })

  it('every assigned sow can be assessed — no "not available" section (only archived sows would be)', () => {
    renderModal()
    setCategory('health-monitoring')
    openSows()
    const canBeAssessed = screen.getByTestId('sow-section-assigned-in-gestation')
    expect(canBeAssessed.textContent).toBe(`${en.assignedSowsLabel} · ${en.healthCanBeAssessed} (3)`)
    expect(screen.queryByTestId('sow-section-assigned-open')).toBeNull()
    expect(screen.getByTestId('sow-section-not-assigned').textContent).toBe(`${en.notAssignedSowsLabel} (1)`)
  })

  it('without a caretaker, Open sows can be selected too', () => {
    renderModal()
    setCategory('health-monitoring')
    openSows()
    expect(option('s3').disabled).toBe(false) // In Gestation, unassigned — fine for the Owner's own task
    expect(option('s4').disabled).toBe(false)
  })

  it('switching to Health Monitoring keeps a selected Open sow', () => {
    renderModal()
    assignTo('c1')
    openSows()
    fireEvent.click(option('s1'))
    fireEvent.click(option('s4'))
    setCategory('health-monitoring')
    expect(screen.getByText(formatTranslation(en.sowsSelectedCountMany, { n: 2 }))).toBeTruthy()
  })
})
