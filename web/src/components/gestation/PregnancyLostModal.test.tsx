// "Pregnancy lost?" — how a confirmed pregnancy was found to have failed
// (RRL 3.2.7 [51][52]; abortion [12]): back in heat, aborted, scan not pregnant, didn't farrow by her
// due date (only from then), or Other with a written note.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { PregnancyLostModal } from './PregnancyLostModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import type { Breeding } from '../../lib/types'

const en = translations.en
const breeding = (dueInDays: number) =>
  ({
    id: 'b1', sowId: 's1', sowNumber: 'AUG 31', breedingDate: addDaysToDate(getTodayString(), -60),
    expectedFarrowingDate: addDaysToDate(getTodayString(), dueInDays), gestationDays: 114,
    pregnancyStatus: 'confirmed', completed: false, breedingAttempts: [],
  }) as unknown as Breeding

function renderModal(b: Breeding) {
  const onSave = vi.fn(async () => true)
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <PregnancyLostModal breeding={b} onClose={vi.fn()} onSave={onSave} />
    </LanguageContext.Provider>,
  )
  return onSave
}

afterEach(cleanup)

describe('PregnancyLostModal', () => {
  it('offers the five ways a pregnancy is found lost', () => {
    renderModal(breeding(50))
    for (const key of [
      'lostReasonReturnedToHeat',
      'lostReasonAborted',
      'lostReasonNegativeScan',
      'lostReasonNotFarrowed',
      'lostReasonOther',
    ] as const) {
      expect(screen.getByText(en[key])).toBeTruthy()
    }
  })

  it('"didn\'t farrow by her due date" waits for her due date', () => {
    renderModal(breeding(50))
    const notFarrowed = screen.getByTestId('lost-reason-not-farrowed').querySelector('input') as HTMLInputElement
    expect(notFarrowed.disabled).toBe(true)
    expect(screen.getByTestId('lost-reason-not-farrowed').textContent).toContain('From her due date')
  })

  it('"didn\'t farrow" before about Day 125: a note that she may still farrow — saving still works', async () => {
    // Due 2 days ago (Day 116): before Day 125 → the note.
    const onSave = renderModal(breeding(-2))
    fireEvent.click(screen.getByTestId('lost-reason-not-farrowed').querySelector('input')!)
    expect(screen.getByTestId('lost-may-still-farrow').textContent).toMatch(/^Some sows farrow up to about 125 days after breeding \(around .+\)\. You can still save it\.$/)
    fireEvent.click(screen.getByRole('button', { name: en.markPregnancyLost }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ reason: 'not-farrowed' })))
  })

  it('"didn\'t farrow" from Day 125: no note', () => {
    renderModal(breeding(-12))
    fireEvent.click(screen.getByTestId('lost-reason-not-farrowed').querySelector('input')!)
    expect(screen.queryByTestId('lost-may-still-farrow')).toBeNull()
  })

  it('"Other" needs a note, which is sent', async () => {
    const onSave = renderModal(breeding(50))
    fireEvent.click(screen.getByText(en.lostReasonOther))
    const save = screen.getByTestId('pregnancy-lost-save') as HTMLButtonElement
    // No note yet: red under the box, nothing saved.
    fireEvent.click(save)
    expect(screen.getByText(en.writeWhatHappened)).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.change(screen.getByTestId('lost-note'), { target: { value: ' Injured in the pen ' } })
    expect(screen.queryByText(en.writeWhatHappened)).toBeNull()
    fireEvent.click(save)
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ lostDate: getTodayString(), reason: 'other', note: 'Injured in the pen' }),
    )
  })

  it('"scan showed not pregnant" saves without a note', async () => {
    const onSave = renderModal(breeding(50))
    fireEvent.click(screen.getByText(en.lostReasonNegativeScan))
    fireEvent.click(screen.getByTestId('pregnancy-lost-save'))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ lostDate: getTodayString(), reason: 'negative-scan' }))
  })
})
