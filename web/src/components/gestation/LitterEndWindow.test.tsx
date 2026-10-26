// "What happened to all her piglets?" — three choices (Weaned / All died /
// Gone early), each asking only what it needs, and Save sends exactly that.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { LitterEndWindow } from './LitterEndWindow'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { getTodayString } from '../../lib/dates'
import { addDaysToDate } from '../../lib/vaccinationTimeline'
import type { Breeding } from '../../lib/types'

afterEach(cleanup)

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const today = getTodayString()
const litter = (day: number) =>
  ({ id: 'b1', sowId: 's1', sowNumber: 'LW-21', farrowingDate: addDaysToDate(today, -day), bornAlive: 12 }) as Breeding

function open(day: number) {
  const onSave = vi.fn(async () => true)
  const onClose = vi.fn()
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <LitterEndWindow breeding={litter(day)} sowTag="LW-21" busy={false} onClose={onClose} onSave={onSave} />
    </LanguageContext.Provider>,
  )
  return { onSave, onClose }
}
const save = () => screen.getByTestId('after-farrowing-wean-save-b1')

describe('LitterEndWindow', () => {
  it('opens with the three choices and nothing picked; Weaned is locked before Day 21', () => {
    open(1)
    expect(screen.getByText("LW-21's piglets")).toBeTruthy()
    expect(screen.getByText(/· 12 alive · Day 1 of 30 ·/)).toBeTruthy()
    expect(screen.getByText('What happened to all her piglets?')).toBeTruthy()
    expect(screen.getByTestId('after-farrowing-reason-b1-weaned').hasAttribute('disabled')).toBe(true)
    expect(screen.getByText('sold or moved')).toBeTruthy()
    expect(screen.getByText(en.litterOnlySome)).toBeTruthy()
    expect(save().textContent).toBe('Pick what happened')
    expect(save().hasAttribute('disabled')).toBe(true)
  })

  it('All died → Other opens a box to type; Save sends why "other" with the typed text', async () => {
    const { onSave, onClose } = open(1)
    fireEvent.click(screen.getByTestId('after-farrowing-reason-b1-died'))
    // Day 1: watch for her heat signs; her next heat comes about 3 weeks after the first.
    expect(screen.getByText(`${en.litterSumEnded} ${en.litterHeatSecond}`)).toBeTruthy()
    expect(screen.queryByTestId('litter-died-other-text')).toBeNull()
    fireEvent.click(screen.getByTestId('litter-died-why-other'))
    fireEvent.change(screen.getByTestId('litter-died-other-text'), { target: { value: '  crushed  ' } })
    expect(save().textContent).toBe('Save')
    fireEvent.click(save())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(onSave).toHaveBeenCalledWith({ weanedOn: today, reason: 'died', weanedCount: null, why: 'other', note: 'crushed' })
  })

  it('All died → six single reasons; a picked one (not Other) sends no note', async () => {
    const { onSave } = open(1)
    fireEvent.click(screen.getByTestId('after-farrowing-reason-b1-died'))
    for (const [v, label] of [['crushed', 'Crushed'], ['diarrhea', 'Diarrhea'], ['sick', 'Sick'], ['weak', 'Weak'], ['cold', 'Cold'], ['other', 'Other']])
      expect(screen.getByTestId(`litter-died-why-${v}`).textContent).toBe(label)
    fireEvent.click(screen.getByTestId('litter-died-why-sick'))
    fireEvent.click(save())
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    expect(onSave).toHaveBeenCalledWith({ weanedOn: today, reason: 'died', weanedCount: null, why: 'sick', note: null })
  })

  it('Gone early → a picked one is sent; Other opens a box and its text is sent', async () => {
    const { onSave } = open(1)
    fireEvent.click(screen.getByTestId('after-farrowing-reason-b1-gone'))
    expect(screen.getByTestId('litter-gone-why-sold').textContent).toBe('Sold')
    expect(screen.queryByTestId('litter-gone-note')).toBeNull()
    fireEvent.click(screen.getByTestId('litter-gone-why-other'))
    fireEvent.change(screen.getByTestId('litter-gone-note'), { target: { value: 'Sold for lechon' } })
    fireEvent.click(save())
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    expect(onSave).toHaveBeenCalledWith({ weanedOn: today, reason: 'gone', weanedCount: null, why: 'other', note: 'Sold for lechon' })
  })

  it('Weaned (Day 24) → early note; the count is needed, starts empty, stops at born alive, and shows how many were not weaned', async () => {
    const { onSave } = open(24)
    fireEvent.click(screen.getByTestId('after-farrowing-reason-b1-weaned'))
    expect(screen.getByText(/^Early\. Her wean day is/)).toBeTruthy()
    const count = screen.getByTestId('after-farrowing-count-b1') as HTMLInputElement
    expect(count.value).toBe('')
    expect(count.placeholder).toBe('12')
    // No count yet: Save waits.
    expect(save().hasAttribute('disabled')).toBe(true)
    fireEvent.change(count, { target: { value: '15' } })
    expect(count.value).toBe('12')
    fireEvent.change(count, { target: { value: '10' } })
    expect(screen.getByText('How many piglets were weaned?')).toBeTruthy()
    expect(screen.getByText('out of 12')).toBeTruthy()
    expect(screen.getByText('2 died, were sold, or were moved before weaning.')).toBeTruthy()
    fireEvent.click(save())
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    expect(onSave).toHaveBeenCalledWith({ weanedOn: today, reason: 'weaned', weanedCount: 10, why: null, note: null })
  })
})
