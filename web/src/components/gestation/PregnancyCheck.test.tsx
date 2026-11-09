// Guided pregnancy check: heat check windows on the Awaiting Check card, the
// "Record heat check" form, the suggested decision, and Confirm without a
// check (allowed, after a soft note). Same rules as the server.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { PendingBreedingCard } from './PendingBreedingCard'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString, parseISODate, toISODate } from '../../lib/dates'
import { checkInputError, checkStatusOf, windowsOf, type PregnancyCheck } from '../../lib/pregnancyCheck'
import type { Breeding } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
afterEach(cleanup)

const en = translations.en
const shift = (date: string, n: number) => {
  const d = parseISODate(date)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}
const no = (checkDate: string) => ({ checkDate, result: 'no-heat' as const, createdAt: null })

describe('pregnancy check rules (same as the server)', () => {
  it('windows: Day 18–24 and Day 38–45', () => {
    expect(windowsOf('2026-10-01')).toEqual({
      first: { from: '2026-10-19', to: '2026-10-25' },
      second: { from: '2026-11-08', to: '2026-11-15' },
    })
  })

  it('phases and suggestions', () => {
    const s = (checks: Parameters<typeof checkStatusOf>[1], today: string) => checkStatusOf('2026-10-01', checks, today)
    expect(s([], '2026-10-10').phase).toBe('before-first')
    expect(s([], '2026-10-20').phase).toBe('first-due')
    expect(s([], '2026-10-30').phase).toBe('first-missed')
    expect(s([no('2026-10-20')], '2026-10-30').phase).toBe('waiting-second')
    expect(s([no('2026-10-20')], '2026-11-10').phase).toBe('second-due')
    expect(s([no('2026-10-20')], '2026-11-20').phase).toBe('second-missed')
    expect(s([no('2026-10-20'), no('2026-11-09')], '2026-11-10')).toMatchObject({ phase: 'no-return', suggestion: 'confirm' })
    expect(s([{ checkDate: '2026-10-21', result: 'heat', createdAt: null }], '2026-10-22')).toMatchObject({
      phase: 'heat-seen',
      suggestion: 'unsuccessful',
    })
    expect(s([{ checkDate: '2026-10-28', result: 'pregnant', createdAt: null }], '2026-10-29').suggestion).toBe('confirm')
  })

  it('input limits: from Day 18, a scan before Day 25 is allowed, not in the future', () => {
    expect(checkInputError({ method: 'boar', result: 'no-heat', checkDate: '2026-10-10' }, '2026-10-01', '2026-10-20')).toBe(
      'heatCheckTooEarly',
    )
    expect(
      checkInputError({ method: 'ultrasound', result: 'pregnant', checkDate: '2026-10-22' }, '2026-10-01', '2026-10-30'),
    ).toBeNull()
    expect(checkInputError({ method: 'boar', result: 'heat', checkDate: '2026-10-21' }, '2026-10-01', '2026-10-20')).toBe(
      'heatCheckDateInvalid',
    )
    expect(checkInputError({ method: 'boar', result: 'heat', checkDate: '2026-10-20' }, '2026-10-01', '2026-10-20')).toBeNull()
  })
})

// ── The card ─────────────────────────────────────────────────────────────

const pending = (bred: string): Breeding =>
  ({
    id: 'b1',
    sowId: 's1',
    sowNumber: 'BELLA',
    breed: 'Landrace',
    breedingDate: bred,
    gestationDays: 114,
    expectedFarrowingDate: shift(bred, 114),
    boarId: '',
    notes: '',
    pregnancyStatus: 'pending',
    breedingAttempts: [{ date: bred, boarId: '', result: 'pending' }],
    completed: false,
  }) as Breeding

const check = (bred: string, day: number, result: PregnancyCheck['result'], method: PregnancyCheck['method'] = 'boar'): PregnancyCheck => ({
  id: `c${day}`,
  breedingId: 'b1',
  sowId: 's1',
  attemptDate: bred,
  checkDate: shift(bred, day),
  day,
  method,
  result,
  notes: '',
  checkedByUid: 'ct-1',
  checkedByRole: 'Caretaker',
  checkedByName: 'Juan',
  createdAt: null,
})

function renderCard(daysAgo: number, checks: PregnancyCheck[] = [], props: Partial<Parameters<typeof PendingBreedingCard>[0]> = {}) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  const bred = shift(getTodayString(), -daysAgo)
  const onConfirm = vi.fn()
  const onRecordCheck = vi.fn(async () => true)
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <PendingBreedingCard
        breeding={pending(bred)}
        busy={false}
        availableBoars={[]}
        onConfirm={onConfirm}
        onUnsuccessful={vi.fn()}
        onRebreed={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        checks={checks.map((c) => ({ ...c, attemptDate: bred, checkDate: shift(bred, c.day) }))}
        onRecordCheck={onRecordCheck}
        onDeleteCheck={vi.fn()}
        {...props}
      />
    </LanguageContext.Provider>,
  )
  return { bred, onConfirm, onRecordCheck }
}

describe('Awaiting Check card — pregnancy check', () => {
  it('before Day 18 the form opens to look at, says when, and cannot save', () => {
    const { onRecordCheck } = renderCard(10)
    fireEvent.click(screen.getByTestId('record-heat-check'))
    expect(screen.getByTestId('heat-sheet-early').textContent).toContain('(Day 18)')
    fireEvent.click(screen.getByTestId('heat-method-boar'))
    fireEvent.click(screen.getByTestId('heat-result-no-heat'))
    expect(screen.queryByTestId('heat-check-error')).toBeNull()
    const save = screen.getByTestId('save-heat-check') as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.click(save)
    expect(onRecordCheck).not.toHaveBeenCalled()
  })

  it('Day 10: rows "Upcoming"; Record can be opened; the next reminder', () => {
    renderCard(10)
    expect(screen.getByTestId('pregnancy-check-status').dataset.phase).toBe('before-first')
    expect(screen.getByTestId('heat-row-1').dataset.kind).toBe('upcoming')
    expect(screen.getByTestId('heat-row-1').textContent).toContain(en.heatRowFirst)
    expect(screen.getByTestId('heat-row-2').textContent).toContain(en.heatRowUpcoming)
    expect((screen.getByTestId('record-heat-check') as HTMLButtonElement).disabled).toBe(false)
    // The line above already says when ("Check her for heat from … (Day 18)") — no repeat.
    expect(screen.queryByTestId('record-heat-check-reason')).toBeNull()
    expect(screen.getByTestId('pregnancy-check-status').textContent).toMatch(/\(Day 18\)$/)
    expect(screen.getByTestId('heat-reminder-line').textContent?.trim()).toMatch(/^Reminder: .+, 6:00 AM$/)
  })

  it('reminder wording: the window\'s first day / last day, at the Settings time; the task\'s own reminder', () => {
    renderCard(18, [], { reminderHour: 7 })
    expect(screen.getByTestId('heat-reminder-line').textContent?.trim()).toMatch(/^Reminder: today · .+, 7:00 AM \(last day\)$/)
    cleanup()
    renderCard(24)
    expect(screen.getByTestId('heat-reminder-line').textContent?.trim()).toBe('Reminder: today, 6:00 AM (last day)')
    cleanup()
    renderCard(20, [], {
      remindersOn: false,
      openHeatTask: { taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Juan', dueDate: getTodayString(), dueTime: '07:00' },
    })
    expect(screen.getByTestId('heat-reminder-line').textContent?.trim()).toMatch(/^Reminder: .+, 7:00 AM$/)
  })

  it('Confirm is an outline button until the checks say she can be confirmed', () => {
    renderCard(20)
    expect(screen.getByRole('button', { name: en.confirmPregnant }).className).toContain('border-emerald-600')
    cleanup()
    renderCard(40, [check('', 20, 'no-heat'), check('', 39, 'no-heat')])
    expect(screen.getByRole('button', { name: en.confirmPregnant }).className).toContain('bg-emerald-600')
  })

  it('reminders off (Settings): the card says so', () => {
    renderCard(10, [], { remindersOn: false })
    expect(screen.getByTestId('heat-reminder-line').textContent).toContain(en.heatReminderOff)
  })

  it('Day 20: 1st row "Due now"; after a no-heat check it shows "✓ No heat · Day 20" and the 2nd is upcoming', () => {
    renderCard(20)
    expect(screen.getByTestId('heat-row-1').dataset.kind).toBe('due')
    cleanup()
    renderCard(21, [check('', 20, 'no-heat')])
    expect(screen.getByTestId('heat-row-1').textContent).toContain('✓ No heat · Day 20')
    expect(screen.getByTestId('heat-row-2').dataset.kind).toBe('upcoming')
    expect(screen.getByTestId('pregnancy-check-status').textContent).toMatch(/^Likely pregnant · check again from /)
  })

  it('a window passed with no check: "Missed"', () => {
    renderCard(30)
    expect(screen.getByTestId('heat-row-1').dataset.kind).toBe('missed')
    expect((screen.getByTestId('record-heat-check') as HTMLButtonElement).disabled).toBe(false)
  })

  it('an open Heat Check task shows who and when instead of Assign', () => {
    renderCard(20, [], {
      onAssignCheck: vi.fn(),
      openHeatTask: { taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Juan', dueDate: getTodayString() },
    })
    expect(screen.queryByTestId('assign-heat-check')).toBeNull()
    expect(screen.getByTestId('heat-open-task').textContent).toMatch(/^Juan · by /)
    // Green box = given to her caretaker, with what it means.
    expect(screen.getByTestId('heat-who').getAttribute('data-given')).toBe('caretaker')
    expect(screen.getByTestId('heat-who-note').textContent).toBe("It's on Juan's task list — any caretaker can also record it")
  })

  it('a late task says so in red ("You · 2 days late (was due …)") and drops its past reminder', () => {
    const due = toISODate(new Date(parseISODate(getTodayString()).getTime() - 2 * 86400000))
    renderCard(20, [], {
      onAssignCheck: vi.fn(),
      onChangeHeatTask: vi.fn(),
      openHeatTask: { taskId: 't1', sowId: 's1', assignedTo: null, assigneeName: null, dueDate: due },
    })
    const line = screen.getByTestId('heat-open-task')
    expect(line.textContent?.startsWith('You · 2 days late (was due ')).toBe(true)
    expect(line.getAttribute('data-late')).toBe('yes')
    expect(line.className).toContain('text-red-700')
    expect(screen.queryByTestId('heat-reminder-line')).toBeNull()
  })

  it('your own task: still "You · by …" with green "Give to caretaker" — it moves your task (no second one)', () => {
    const onChangeHeatTask = vi.fn()
    renderCard(20, [], {
      onAssignCheck: vi.fn(),
      onChangeHeatTask,
      openHeatTask: { taskId: 't1', sowId: 's1', assignedTo: null, assigneeName: null, dueDate: getTodayString() },
    })
    expect(screen.getByTestId('heat-open-task').textContent).toMatch(/^You · by /)
    expect(screen.getByTestId('heat-who').getAttribute('data-given')).toBe('me')
    // Same button as when she has no task: it's You either way.
    expect(screen.queryByTestId('change-heat-task')).toBeNull()
    fireEvent.click(screen.getByTestId('assign-heat-check'))
    expect(onChangeHeatTask).toHaveBeenCalled()
  })

  it('given to a caretaker: calm grey "Change"', () => {
    const onChangeHeatTask = vi.fn()
    renderCard(20, [], {
      onAssignCheck: vi.fn(),
      onChangeHeatTask,
      openHeatTask: { taskId: 't1', sowId: 's1', assignedTo: 'c1', assigneeName: 'Kurtaker', dueDate: getTodayString() },
    })
    expect(screen.queryByTestId('assign-heat-check')).toBeNull()
    fireEvent.click(screen.getByTestId('change-heat-task'))
    expect(onChangeHeatTask).toHaveBeenCalled()
  })

  it('"Assign heat check" is offered until the pregnancy is decided', () => {
    const onAssignCheck = vi.fn()
    renderCard(20, [], { onAssignCheck })
    // Said plainly: you check her, unless you give it to her caretaker.
    expect(screen.getByTestId('heat-who').textContent).toContain(en.heatWhoTitle)
    expect(screen.getByTestId('heat-open-task').textContent).toBe('You')
    expect(screen.getByTestId('assign-heat-check').textContent).toBe(en.heatWhoChoose)
    fireEvent.click(screen.getByTestId('assign-heat-check'))
    expect(onAssignCheck).toHaveBeenCalled()
    cleanup()
    renderCard(21, [check('', 20, 'heat')], { onAssignCheck })
    expect(screen.queryByTestId('assign-heat-check')).toBeNull()
  })

  it('no caretakers on the farm: "You · No caretakers on the farm yet" — no button', () => {
    renderCard(20, [], { onAssignCheck: vi.fn(), hasCaretaker: false })
    expect(screen.getByTestId('heat-open-task').textContent).toBe('You · No caretakers on the farm yet')
    expect(screen.queryByTestId('assign-heat-check')).toBeNull()
  })

  it('Day 20: "1st heat check now"; recording a check sends how and what was seen', async () => {
    const { onRecordCheck } = renderCard(20)
    expect(screen.getByTestId('pregnancy-check-status').textContent).toBe(en.heatPhaseFirstDue)
    fireEvent.click(screen.getByTestId('record-heat-check'))
    // Nothing picked: Save says what's missing, in red, and saves nothing.
    fireEvent.click(screen.getByTestId('save-heat-check'))
    expect(screen.getByText(en.pickHeatResult)).toBeTruthy()
    expect(screen.getByText(en.pickHeatMethod)).toBeTruthy()
    expect(onRecordCheck).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('heat-method-boar'))
    expect(screen.queryByText(en.pickHeatMethod)).toBeNull()
    expect(screen.getByText(en.heatSignsHint)).toBeTruthy()
    fireEvent.click(screen.getByTestId('heat-result-no-heat'))
    fireEvent.click(screen.getByTestId('save-heat-check'))
    await waitFor(() =>
      expect(onRecordCheck).toHaveBeenCalledWith({ method: 'boar', result: 'no-heat', checkDate: getTodayString(), notes: '' }),
    )
    await waitFor(() => expect(screen.queryByTestId('heat-check-form')).toBeNull())
  })

  it('pressing and the boar can be picked together and save as one', async () => {
    const { onRecordCheck } = renderCard(20)
    fireEvent.click(screen.getByTestId('record-heat-check'))
    fireEvent.click(screen.getByTestId('heat-method-back-pressure'))
    fireEvent.click(screen.getByTestId('heat-method-boar'))
    expect(screen.getByTestId('heat-method-back-pressure').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('heat-method-boar').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByTestId('heat-result-no-heat'))
    fireEvent.click(screen.getByTestId('save-heat-check'))
    await waitFor(() =>
      expect(onRecordCheck).toHaveBeenCalledWith({ method: 'back-pressure+boar', result: 'no-heat', checkDate: getTodayString(), notes: '' }),
    )
  })

  it('ultrasound stays on its own, asks what the scan showed, and warns before Day 25 but still saves', () => {
    renderCard(30)
    fireEvent.click(screen.getByTestId('record-heat-check'))
    fireEvent.click(screen.getByTestId('heat-method-boar'))
    fireEvent.click(screen.getByTestId('heat-result-heat'))
    fireEvent.click(screen.getByTestId('heat-method-ultrasound'))
    expect(screen.getByTestId('heat-method-boar').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText(en.scanResultLabel)).toBeTruthy()
    expect(screen.queryByTestId('heat-result-heat')).toBeNull()
    expect(screen.queryByTestId('heat-check-meaning')).toBeNull()
    fireEvent.click(screen.getByTestId('heat-result-pregnant'))
    expect(screen.getByTestId('heat-check-meaning').textContent).toContain(en.heatMeaningScanPregnant)
    fireEvent.click(screen.getByTestId('heat-result-not-pregnant'))
    expect(screen.getByTestId('heat-check-meaning').textContent).toContain(en.heatMeaningScanNot)
    cleanup()
    renderCard(20)
    fireEvent.click(screen.getByTestId('record-heat-check'))
    fireEvent.click(screen.getByTestId('heat-method-ultrasound'))
    fireEvent.click(screen.getByTestId('heat-result-pregnant'))
    expect(screen.getByTestId('heat-scan-early-note').textContent).toBe(en.heatCheckUltrasoundFrom)
    expect((screen.getByTestId('save-heat-check') as HTMLButtonElement).disabled).toBe(false)
  })

  it('after "No heat" she can still be scanned; going back to heat locks the answer again', () => {
    renderCard(30, [check('', 20, 'no-heat')])
    fireEvent.click(screen.getByRole('button', { name: en.sawHeatButton }))
    expect(screen.getByTestId('heat-sheet-saw-note')).toBeTruthy()
    fireEvent.click(screen.getByTestId('heat-method-ultrasound'))
    expect(screen.queryByTestId('heat-sheet-saw-note')).toBeNull()
    expect(screen.getByTestId('heat-result-pregnant')).toBeTruthy()
    fireEvent.click(screen.getByTestId('heat-method-ultrasound'))
    expect(screen.getByTestId('heat-sheet-saw-note')).toBeTruthy()
    expect(screen.getByTestId('heat-result-heat').getAttribute('aria-pressed')).toBe('true')
  })

  it('"What this means" shows while choosing', () => {
    renderCard(22)
    fireEvent.click(screen.getByTestId('record-heat-check'))
    fireEvent.click(screen.getByTestId('heat-result-no-heat'))
    expect(screen.getByTestId('heat-check-meaning').dataset.tone).toBe('good')
    expect(screen.getByTestId('heat-check-meaning').textContent).toContain('likely pregnant')
    fireEvent.click(screen.getByTestId('heat-result-heat'))
    expect(screen.getByTestId('heat-check-meaning').dataset.tone).toBe('bad')
  })

  it('heat seen → "Not pregnant" and Unsuccessful is the suggested button; the check is listed', () => {
    renderCard(21, [{ ...check('', 20, 'heat') }])
    expect(screen.getByTestId('pregnancy-check-status').dataset.phase).toBe('heat-seen')
    expect(screen.getByRole('button', { name: en.notPregnantButton }).dataset.suggested).toBe('true')
    expect(screen.getByTestId('heat-check-result').dataset.tone).toBe('bad')
    expect(screen.getByTestId('pregnancy-check-list').textContent).toContain('Day 20 · Heat seen · Placed beside the boar · by Juan')
    expect(screen.getByTestId('heat-row-1').textContent).toContain('✗ Heat seen · Day 20')
    expect(screen.getByTestId('heat-row-2').dataset.kind).toBe('not-needed')
    expect((screen.getByTestId('record-heat-check') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('record-heat-check-reason').textContent).toBe(en.recordHeatSeen)
    expect(screen.queryByTestId('heat-reminder-line')).toBeNull()
  })

  it('no heat at both checks → Confirm is suggested and confirms straight away', () => {
    const { onConfirm } = renderCard(40, [check('', 20, 'no-heat'), check('', 39, 'no-heat')])
    expect(screen.getByTestId('pregnancy-check-status').textContent).toBe(en.heatPhaseNoReturn)
    // "Checks done" sits right above the buttons, like every card's line.
    expect(screen.getByTestId('checks-done-line').textContent).toBe(en.recordChecksDone)
    const confirm = screen.getByRole('button', { name: en.confirmPregnant })
    expect(confirm.dataset.suggested).toBe('true')
    fireEvent.click(confirm)
    // Asked once: what happens next — no extra note when both checks are done.
    expect(screen.getByTestId('confirm-pregnant-dialog')).toBeTruthy()
    expect(screen.queryByTestId('confirm-without-check')).toBeNull()
    fireEvent.click(screen.getByTestId('confirm-pregnant-yes'))
    expect(onConfirm).toHaveBeenCalled()
  })

  it('Confirm with no check: a soft note first, then confirm', () => {
    const { onConfirm } = renderCard(20)
    fireEvent.click(screen.getByRole('button', { name: en.confirmPregnant }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByTestId('confirm-without-check').textContent).toContain('BELLA')
    fireEvent.click(screen.getByTestId('confirm-pregnant-yes'))
    expect(onConfirm).toHaveBeenCalled()
  })

  it('Not pregnant: locked before Day 18 (no heat seen), then asks first with why', () => {
    renderCard(6)
    expect((screen.getByTestId('not-pregnant-button') as HTMLButtonElement).disabled).toBe(true)
  })

  it('a check from an earlier attempt (before rebreeding) does not count', () => {
    renderCard(20, [], {
      checks: [{ ...check('2026-01-01', 20, 'heat'), attemptDate: '2026-01-01', checkDate: '2026-01-21' }],
    })
    expect(screen.getByTestId('pregnancy-check-status').dataset.phase).toBe('first-due')
  })

  it('without the check handlers (older callers) the card looks as before', () => {
    renderCard(20, [], { onRecordCheck: undefined })
    expect(screen.queryByTestId('pregnancy-check-b1')).toBeNull()
  })
})
