// ⋮ → Delete Boar. Never used: a simple "Are you sure?". Used in breedings:
// the warning (his breedings stay, with his number) and the code first.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { BoarDetailsPage } from './BoarDetailsPage'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as breedingsApi from '../../lib/api/breedings'
import * as boarsApi from '../../lib/api/boars'
import type { Boar, Breeding } from '../../lib/types'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../lib/api/breedings', async (o) => {
  const a = await o<typeof import('../../lib/api/breedings')>()
  return { ...a, breedingApi: { ...a.breedingApi, list: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (o) => {
  const a = await o<typeof import('../../lib/api/boars')>()
  return { ...a, boarApi: { ...a.boarApi, get: vi.fn(), remove: vi.fn() } }
})

const en = translations.en
const BOAR = { id: 'b1', boarNumber: 'DUROC-1', breed: 'Duroc', archived: true } as unknown as Boar
const bredWith = (boarId: string, attemptBoarId = boarId): Breeding =>
  ({
    id: 'br1', sowId: 's1', sowNumber: 'BELLA', breed: 'Landrace', breedingDate: '2026-05-01', gestationDays: 114,
    expectedFarrowingDate: '2026-08-23', boarId, notes: '', pregnancyStatus: 'confirmed',
    breedingAttempts: [{ date: '2026-05-01', boarId: attemptBoarId, result: 'pending' }],
    completed: true, farrowingDate: '2026-08-23', createdAt: '2026-05-01',
  }) as Breeding

function renderPage() {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => {
    const template = en[key] ?? key
    return values ? formatTranslation(template, values) : template
  }
  render(
    <MemoryRouter initialEntries={['/boars/b1']}>
      <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
        <Routes>
          <Route path="/boars/:id" element={<BoarDetailsPage />} />
        </Routes>
      </LanguageContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(boarsApi.boarApi.get).mockResolvedValue(BOAR)
  vi.mocked(boarsApi.boarApi.remove).mockReset().mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('Boar details — ⋮ → Delete Boar', () => {
  const openDelete = async () => {
    fireEvent.click(await screen.findByRole('button', { name: en.moreActions }))
    fireEvent.click(screen.getByTestId('delete-boar-menu-item'))
  }

  it('used in a breeding (even an earlier try): the warning and the code, then deleted with withRecords', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([bredWith('other', 'b1')])
    renderPage()
    await openDelete()
    expect(screen.getByText(formatTranslation(en.deleteBoarUsedIntro, { n: 1 }))).toBeTruthy()
    const confirm = screen.getByTestId('delete-with-code-confirm') as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText(en.enterCodePlaceholder), {
      target: { value: screen.getByTestId('delete-code').textContent },
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(boarsApi.boarApi.remove).toHaveBeenCalledWith('b1', { withRecords: true }))
  })

  it('never used: a simple "Are you sure?" — no code', async () => {
    vi.mocked(breedingsApi.breedingApi.list).mockResolvedValue([bredWith('other')])
    renderPage()
    await openDelete()
    expect(screen.queryByTestId('delete-with-code')).toBeNull()
    expect(screen.getByText(en.deleteBoarTitle)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en.delete }))
    await waitFor(() => expect(boarsApi.boarApi.remove).toHaveBeenCalledWith('b1', { withRecords: false }))
  })
})
