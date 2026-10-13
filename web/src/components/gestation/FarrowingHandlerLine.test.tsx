// Gestation card: "Assigned: …" + "Kurtaker can record farrowing [switch]" —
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

describe('FarrowingHandlerLine', () => {
  it('OFF by default; turning it ON lets her caretaker record this farrowing', async () => {
    const onChanged = renderLine(AUG31, 'c1')
    expect(screen.getByTestId('farrowing-handler-b1').textContent).toContain('Assigned: Kurtaker')
    const sw = screen.getByRole('switch', { name: 'Kurtaker can record farrowing' })
    expect(sw.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(sw)
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', 'c1'))
    expect(onChanged).toHaveBeenCalled()
  })

  it('ON: turning it OFF means only the Owner records it', async () => {
    renderLine({ ...AUG31, farrowingCaretakerId: 'c1' }, 'c1')
    const sw = screen.getByRole('switch', { name: 'Kurtaker can record farrowing' })
    expect(sw.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(sw)
    await waitFor(() => expect(breedingsApi.breedingApi.setFarrowingHandler).toHaveBeenCalledWith('b1', null))
  })

  it('not assigned: no switch — assign her on the Caretaker page first', () => {
    renderLine(AUG31, null)
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.getByText(en.assignOnCaretakerPageHint)).toBeTruthy()
  })
})
