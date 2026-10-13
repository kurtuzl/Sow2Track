// Editing a Heat Check / Health Assessment task: a simple form — who, when,
// a note and the name; the sow and kind of task stay.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { EditTaskModal } from './EditTaskModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as tasksApi from '../../lib/api/tasks'
import * as breedingsApi from '../../lib/api/breedings'
import * as checksApi from '../../lib/api/pregnancyChecks'
import type { Caretaker, Sow, Task } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/tasks', async (o) => {
  const a = await o<typeof import('../../lib/api/tasks')>()
  return { ...a, taskApi: { ...a.taskApi, update: vi.fn() } }
})
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn(async () => []) } }
})
vi.mock('../../lib/api/pregnancyChecks', async (o) => {
  const a = await o<typeof import('../../lib/api/pregnancyChecks')>()
  return { ...a, pregnancyCheckApi: { ...a.pregnancyCheckApi, list: vi.fn(async () => []) } }
})
afterEach(cleanup)

const en = translations.en
const lang = {
  language: 'en' as const,
  setLanguage: vi.fn(async () => {}),
  t: (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  },
}
const MARIA = { id: 'c1', name: 'Maria Santos', status: 'active' } as Caretaker
const BELLA = { id: 's1', tagId: 'BELLA', assignedTo: 'c1', archived: false } as Sow
const task = (over: Partial<Task>): Task =>
  ({
    id: 't1', title: 'Heat check - BELLA', description: '', category: 'heat-check', sowId: 's1',
    dueDate: '2026-10-17', dueTime: '07:00', completed: false, assignedTo: null, action: 'heat_check', ...over,
  }) as Task

beforeEach(() => {
  vi.mocked(tasksApi.taskApi.update).mockReset().mockResolvedValue(task({}))
  void breedingsApi
  void checksApi
})

describe('Edit — Heat Check / Health Assessment task', () => {
  it('a Heat Check task: sow locked, "Me" for your own, her caretaker offered; no category or sow fields', async () => {
    const onUpdated = vi.fn()
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal task={task({})} sows={[BELLA]} caretakers={[MARIA]} onClose={vi.fn()} onUpdated={onUpdated} />
      </LanguageContext.Provider>,
    )
    expect(screen.getByText(en.editHeatTaskTitle)).toBeTruthy()
    expect(screen.getByText(en.taskSowLockedNote)).toBeTruthy()
    expect(screen.queryByLabelText(en.categoryLabel)).toBeNull()
    expect(screen.getByTestId('edit-who-me').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('auto-task-name').textContent).toContain('Heat check - BELLA')
    fireEvent.click(screen.getByTestId('edit-who-c1'))
    fireEvent.click(screen.getByRole('button', { name: en.saveChanges }))
    await waitFor(() =>
      expect(tasksApi.taskApi.update).toHaveBeenCalledWith('t1', {
        title: 'Heat check - BELLA', description: '', dueDate: '2026-10-17', dueTime: '07:00', assignedTo: 'c1',
      }),
    )
  })

  it('a Health Assessment task for her caretaker: her caretaker selected; "Me" can take it back', () => {
    render(
      <LanguageContext.Provider value={lang}>
        <EditTaskModal
          task={task({ action: 'health_assessment', category: 'health-monitoring', assignedTo: 'c1', title: 'Health Assessment - BELLA' })}
          sows={[BELLA]}
          caretakers={[MARIA]}
          onClose={vi.fn()}
          onUpdated={vi.fn()}
        />
      </LanguageContext.Provider>,
    )
    expect(screen.getByText(en.editHealthTaskTitle)).toBeTruthy()
    expect(screen.getByTestId('edit-who-me').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('edit-who-c1').getAttribute('aria-pressed')).toBe('true')
  })
})
