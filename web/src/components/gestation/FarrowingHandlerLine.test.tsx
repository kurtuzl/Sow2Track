// Gestation card: "Farrows her: You [Give to caretaker ›]" — opens the shared
// "Who will do it?" window: any active caretaker (no sow assignment), names
// only; picking Me takes it back. "Change" is calm grey once given.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { FarrowingHandlerLine } from './FarrowingHandlerLine'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import type { Breeding, Caretaker } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, setFarrowingHandler: vi.fn() } }
})
afterEach(cleanup)

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const KURT = { id: 'c1', name: 'Kurtaker', status: 'active' } as Caretaker
const JUAN = { id: 'c2', name: 'Juan', status: 'active' } as Caretaker
const AUG31 = { id: 'b1', sowId: 's1', sowNumber: 'AUG 31', farrowingCaretakerId: null } as Breeding

beforeEach(() => {
  vi.mocked(breedingsApi.breedingApi.setFarrowingHandler).mockReset().mockResolvedValue(AUG31)
})

function renderLine(breeding: Breeding, assignedTo: string | null, onChanged = vi.fn()) {
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <FarrowingHandlerLine
        breeding={breeding}
        assignedTo={assignedTo}
        caretakers={[KURT, JUAN]}
        breedings={[{ id: 'b9', sowId: 's9', completed: false, farrowingCaretakerId: 'c2' } as Breeding]}
        onChanged={onChanged}
      />
    </LanguageContext.Provider>,
  )
  return onChanged
}

describe('FarrowingHandlerLine — "Who will farrow her?"', () => {
  it('You by default; "Give to caretaker" opens the Who window — pick, Save', async () => {
    const onChanged = renderLine(AUG31, 'c1')
    // No separate caretaker badge — the box itself names her.
    expect(screen.getByTestId('farrowing-handler-b1').textContent).not.toContain('Caretaker: Kurtaker')
    // The shared "who" box: white while it's yours, with who gets the reminders.
    expect(screen.getByTestId('farrowing-who-b1').textContent).toContain('Farrows her')
    expect(screen.getByTestId('farrowing-who-value-b1').textContent).toBe('You')
    expect(screen.getByTestId('farrowing-who-b1').className).toContain('bg-white')
    expect(screen.getByTestId('farrowing-who-b1').textContent).toContain(en.farrowMineNote)
    const button = screen.getByTestId('farrowing-switch-b1')
    expect(button.textContent).toBe('Give to caretaker')
    fireEvent.click(button)
    expect(button.className).toContain('bg-emerald-600') // green: something to do
    // The shared list: Me (picked), then every caretaker — names only.
    expect(screen.getByText('Who will farrow her?')).toBeTruthy()
    expect(screen.getByTestId('who-me').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('who-c1').textContent).toBe('KKurtaker')
    expect(screen.getByTestId('who-c2').textContent).toBe('JJuan')
    fireEvent.click(screen.getByTestId('who-c1'))
    fireEvent.click(screen.getByTestId('farrowing-save-b1'))
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', 'c1'))
    expect(onChanged).toHaveBeenCalled()
  })

  it('handed over: "Kurtaker · Change" — picking Me makes it yours again', async () => {
    renderLine({ ...AUG31, farrowingCaretakerId: 'c1' }, 'c1')
    expect(screen.getByTestId('farrowing-who-value-b1').textContent).toBe('Kurtaker')
    // Her name in green = handed to her caretaker.
    expect(screen.getByTestId('farrowing-who-b1').getAttribute('data-given')).toBe('caretaker')
    // Given: the soft green box, the name in green.
    expect(screen.getByTestId('farrowing-who-b1').className).toContain('bg-emerald-50')
    expect(screen.getByTestId('farrowing-who-value-b1').className).toContain('text-emerald-800')
    const button = screen.getByTestId('farrowing-switch-b1')
    expect(button.textContent).toBe('Change')
    expect(button.className).toContain('text-neutral-700')
    fireEvent.click(button)
    expect(screen.getByTestId('who-c1').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByTestId('who-me'))
    fireEvent.click(screen.getByTestId('farrowing-save-b1'))
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', null))
  })

  it('no caretakers on the farm: "You · No caretakers on the farm yet" — nothing to give', () => {
    render(
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <FarrowingHandlerLine breeding={AUG31} caretakers={[]} onChanged={vi.fn()} />
      </LanguageContext.Provider>,
    )
    expect(screen.getByTestId('farrowing-who-value-b1').textContent).toBe('You · No caretakers on the farm yet')
    expect(screen.queryByTestId('farrowing-switch-b1')).toBeNull()
    expect(screen.queryByTestId('farrowing-give-b1')).toBeNull()
  })
})
