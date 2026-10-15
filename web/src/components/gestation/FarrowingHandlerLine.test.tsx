// Gestation card: "Assigned: …" + "Kurtaker can farrow this sow [switch]" —
// only her assigned caretaker can be allowed; OFF = only the Owner records it.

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
const AUG31 = { id: 'b1', sowId: 's1', sowNumber: 'AUG 31', farrowingCaretakerId: null } as Breeding

beforeEach(() => {
  vi.mocked(breedingsApi.breedingApi.setFarrowingHandler).mockReset().mockResolvedValue(AUG31)
})

function renderLine(breeding: Breeding, assignedTo: string | null, onChanged = vi.fn()) {
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <FarrowingHandlerLine breeding={breeding} assignedTo={assignedTo} caretakers={[KURT]} onChanged={onChanged} />
    </LanguageContext.Provider>,
  )
  return onChanged
}

describe('FarrowingHandlerLine — "Who will farrow her?"', () => {
  it('You by default; "Give to Kurtaker" hands this farrowing to her caretaker', async () => {
    const onChanged = renderLine(AUG31, 'c1')
    // No separate caretaker badge — the box itself names her.
    expect(screen.getByTestId('farrowing-handler-b1').textContent).not.toContain('Caretaker: Kurtaker')
    // One plain row on the card's list — no box, no extra note line.
    expect(screen.getByTestId('farrowing-who-b1').textContent).toContain('Farrows her')
    expect(screen.getByTestId('farrowing-who-value-b1').textContent).toBe('You')
    expect(screen.getByTestId('farrowing-who-b1').className).not.toContain('border')
    expect(screen.queryByTestId('farrowing-who-note-b1')).toBeNull()
    const button = screen.getByTestId('farrowing-switch-b1')
    expect(button.textContent).toBe('Give to Kurtaker')
    fireEvent.click(button)
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', 'c1'))
    expect(onChanged).toHaveBeenCalled()
  })

  it('handed over: "Kurtaker · Take back" makes it yours again', async () => {
    renderLine({ ...AUG31, farrowingCaretakerId: 'c1' }, 'c1')
    expect(screen.getByTestId('farrowing-who-value-b1').textContent).toBe('Kurtaker (her caretaker)')
    // Her name in green = handed to her caretaker.
    expect(screen.getByTestId('farrowing-who-b1').getAttribute('data-given')).toBe('caretaker')
    expect(screen.getByTestId('farrowing-who-value-b1').className).toContain('text-emerald-700')
    const button = screen.getByTestId('farrowing-switch-b1')
    expect(button.textContent).toBe('Take back')
    fireEvent.click(button)
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', null))
  })

  it('no caretaker: "You · She has no caretaker yet" — no button', () => {
    renderLine(AUG31, null)
    expect(screen.getByTestId('farrowing-who-value-b1').textContent).toBe('You · She has no caretaker yet')
    expect(screen.queryByTestId('farrowing-switch-b1')).toBeNull()
  })
})
