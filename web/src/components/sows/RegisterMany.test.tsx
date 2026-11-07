// Register Multiple: one by one keeps breed and pen and suggests the next
// number; "Numbers in a row" registers many ear tags at once — numbers
// already used are skipped (with why), rows can be changed or left out.
// Register Single is unchanged.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { SowRegistrationForm } from '../../pages/sows/SowRegistrationForm'
import { BoarRegistrationForm } from '../../pages/sows/BoarRegistrationForm'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'
import type { Sow } from '../../lib/types'
import { pickMenu } from '../ui/menuSelectTesting'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('../../lib/api/sows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/sows')>()
  return { ...actual, sowApi: { ...actual.sowApi, list: vi.fn(async () => []), create: vi.fn() } }
})
vi.mock('../../lib/api/boars', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/boars')>()
  return { ...actual, boarApi: { ...actual.boarApi, list: vi.fn(async () => []), create: vi.fn() } }
})

const en = translations.en
const fill = (key: TranslationKey, values: Record<string, string | number>) => formatTranslation(en[key], values)

function withLanguage(ui: ReactNode) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  return render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>,
  )
}

// On the farm already: S-043 and 003 (here), 017 (sold — archived).
const FARM = [
  { id: 'a', tagId: 'S-043', archived: false },
  { id: 'b', tagId: '003', archived: false },
  { id: 'c', tagId: '017', archived: true, archiveReason: 'sold', leftOn: '2026-03-04' },
] as unknown as Sow[]

beforeEach(() => {
  vi.mocked(sowsApi.sowApi.list).mockResolvedValue(FARM)
  vi.mocked(sowsApi.sowApi.create).mockImplementation(async (input) => ({ id: `id-${input.tagId}`, ...input }) as never)
})
afterEach(() => {
  cleanup()
  vi.mocked(sowsApi.sowApi.create).mockReset()
})

describe('Register Multiple — one by one', () => {
  it('after Save & Add Another: breed and pen stay, the next free number is filled in (used ones skipped)', async () => {
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('id-type-ear_tag'))
    const tag = screen.getByLabelText(en.idLabelEarTag) as HTMLInputElement
    // Wait for the farm's numbers.
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())
    fireEvent.change(tag, { target: { value: 'S-041' } })
    fireEvent.change(screen.getByLabelText(new RegExp(en.penLabel)), { target: { value: 'Pen 2' } })
    pickMenu(screen.getByLabelText(en.breed), 'Duroc')
    fireEvent.change(screen.getByLabelText(/^Weight/), { target: { value: '150' } })
    fireEvent.click(screen.getByText(en.saveAndAddAnother))
    await waitFor(() => expect((screen.getByLabelText(en.idLabelEarTag) as HTMLInputElement).value).toBe('S-042'))
    expect(screen.getByLabelText(en.breed).textContent).toBe('Duroc')
    expect((screen.getByLabelText(new RegExp(en.penLabel)) as HTMLInputElement).value).toBe('Pen 2')
    expect((screen.getByLabelText(/^Weight/) as HTMLInputElement).value).toBe('')
    expect(screen.getByTestId('register-kept').textContent).toContain(fill('regKept', { prev: 'S-041', what: 'Duroc · Pen 2' }))
    expect(screen.getByTestId('register-next-hint').textContent).toBe(fill('regNextHint', { prev: 'S-041' }))

    // S-042 saved: S-043 is already on the farm, so S-044.
    fireEvent.click(screen.getByText(en.saveAndAddAnother))
    await waitFor(() => expect((screen.getByLabelText(en.idLabelEarTag) as HTMLInputElement).value).toBe('S-044'))
    expect(screen.getByTestId('register-next-hint').textContent).toBe(fill('regNextSkip', { used: 'S-043', id: 'S-044' }))
    expect(vi.mocked(sowsApi.sowApi.create).mock.calls.map((c) => [c[0].tagId, c[0].breed, c[0].pen])).toEqual([
      ['S-041', 'Duroc', 'Pen 2'],
      ['S-042', 'Duroc', 'Pen 2'],
    ])
  })

  it('a name: breed and pen stay, the name box is empty', async () => {
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('id-type-name'))
    fireEvent.change(screen.getByLabelText(en.idLabelName), { target: { value: 'Bebang' } })
    pickMenu(screen.getByLabelText(en.breed), 'Berkshire')
    fireEvent.click(screen.getByText(en.saveAndAddAnother))
    await waitFor(() => expect(screen.getByTestId('register-kept')).toBeTruthy())
    expect((screen.getByLabelText(en.idLabelName) as HTMLInputElement).value).toBe('')
    expect(screen.getByLabelText(en.breed).textContent).toBe('Berkshire')
    expect(screen.queryByTestId('register-next-hint')).toBeNull()
  })

  it('Register Single: no ways to pick, nothing kept (as before)', () => {
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    expect(screen.queryByTestId('register-way-inARow')).toBeNull()
    expect(screen.getByRole('button', { name: en.addSow })).toBeTruthy()
  })
})

describe('Register Multiple — numbers in a row', () => {
  async function openList(from = '001', to = '020') {
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('register-way-inARow'))
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())
    fireEvent.change(screen.getByTestId('row-from'), { target: { value: from } })
    fireEvent.change(screen.getByTestId('row-to'), { target: { value: to } })
    pickMenu(screen.getByLabelText(en.breed), 'Duroc')
    fireEvent.change(screen.getByLabelText(new RegExp(en.penLabel)), { target: { value: 'Pen 2' } })
    fireEvent.click(screen.getByTestId('row-see-list'))
    await waitFor(() => expect(screen.getByTestId('register-in-a-row-list')).toBeTruthy())
  }
  const registerText = () => screen.getByTestId('row-register').textContent

  it('used numbers are skipped, with why; the math and the button count the new ones', async () => {
    await openList()
    const skipped = screen.getByTestId('row-skipped').textContent!
    expect(skipped).toContain(`003${en.regInFarm}`)
    expect(skipped).toContain('017')
    expect(skipped).toContain('Sold')
    expect(screen.getByTestId('row-sum').textContent).toContain(fill('regNNew', { n: 18 }))
    expect(registerText()).toBe(fill('regRegisterNew', { n: 18, many: en.regManySows }))
    expect(screen.queryByTestId('row-003')).toBeNull()
  })

  it('"+ Add" makes up only for skipped numbers; leaving the last ones out shortens the list (Undo)', async () => {
    await openList()
    fireEvent.click(screen.getByTestId('row-add-more'))
    expect(registerText()).toBe(fill('regRegisterNew', { n: 20, many: en.regManySows }))
    expect(screen.queryByTestId('row-add-more')).toBeNull()
    // Leave out 022 then 021 (the end): the list ends at 020, no new offer.
    fireEvent.click(screen.getByTestId('row-remove-022'))
    fireEvent.click(screen.getByTestId('row-remove-021'))
    expect(screen.queryByTestId('row-021')).toBeNull()
    expect(screen.getByTestId('row-trimmed')).toBeTruthy()
    expect(screen.queryByTestId('row-add-more')).toBeNull()
    expect(registerText()).toBe(fill('regRegisterNew', { n: 18, many: en.regManySows }))
    fireEvent.click(screen.getByTestId('row-undo-trim'))
    expect(registerText()).toBe(fill('regRegisterNew', { n: 20, many: en.regManySows }))
    // In the middle: a "left out" row with Undo.
    fireEvent.click(screen.getByTestId('row-remove-010'))
    expect(screen.getByTestId('row-010').textContent).toContain(en.regLeftOut)
    expect(registerText()).toBe(fill('regRegisterNew', { n: 19, many: en.regManySows }))
    fireEvent.click(screen.getByTestId('row-undo-010'))
    expect(registerText()).toBe(fill('regRegisterNew', { n: 20, many: en.regManySows }))
  })

  it('rows can be changed right there; Register saves each with its own breed, pen and weight', async () => {
    const onSaved = vi.fn()
    const onDone = vi.fn()
    cleanup()
    withLanguage(<SowRegistrationForm onSaved={onSaved} onDone={onDone} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('register-way-inARow'))
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())
    fireEvent.change(screen.getByTestId('row-from'), { target: { value: '001' } })
    fireEvent.change(screen.getByTestId('row-to'), { target: { value: '004' } })
    pickMenu(screen.getByLabelText(en.breed), 'Duroc')
    fireEvent.click(screen.getByTestId('row-see-list'))
    pickMenu(screen.getByLabelText(`${en.regColBreed} 002`), 'Landrace')
    fireEvent.change(screen.getByLabelText(`${en.regColWeight} 004`), { target: { value: '120' } })
    fireEvent.click(screen.getByTestId('row-register'))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(vi.mocked(sowsApi.sowApi.create).mock.calls.map((c) => [c[0].tagId, c[0].idType, c[0].breed, c[0].weight])).toEqual([
      ['001', 'ear_tag', 'Duroc', ''],
      ['002', 'ear_tag', 'Landrace', ''],
      ['004', 'ear_tag', 'Duroc', '120'],
    ])
    expect(onSaved).toHaveBeenCalledTimes(3)
  })

  it("each row's pen: a menu of the farm's pens; + New pen… types one, then every row can pick it", async () => {
    vi.mocked(sowsApi.sowApi.list).mockResolvedValue([...FARM, { id: 'p', tagId: 'P-1', pen: 'Pen 3', archived: false } as unknown as Sow])
    const onDone = vi.fn()
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={onDone} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('register-way-inARow'))
    await waitFor(() => expect(sowsApi.sowApi.list).toHaveBeenCalled())
    fireEvent.change(screen.getByTestId('row-from'), { target: { value: '001' } })
    fireEvent.change(screen.getByTestId('row-to'), { target: { value: '002' } })
    fireEvent.click(screen.getByTestId('row-see-list'))
    // A farm pen, from the menu.
    await waitFor(() => {
      fireEvent.click(screen.getByTestId('row-pen-001'))
      expect(screen.getByRole('option', { name: /Pen 3/ })).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('option', { name: /Pen 3/ }))
    expect(screen.getByTestId('row-pen-001').textContent).toBe('Pen 3')
    // A new one, typed.
    pickMenu(screen.getByTestId('row-pen-002'), '__new__')
    fireEvent.change(screen.getByTestId('row-pen-new-002'), { target: { value: 'Pen 9' } })
    fireEvent.blur(screen.getByTestId('row-pen-new-002'))
    expect(screen.getByTestId('row-pen-002').textContent).toBe('Pen 9')
    // …and the other rows can pick it now.
    fireEvent.click(screen.getByTestId('row-pen-001'))
    expect(screen.getByRole('option', { name: /Pen 9/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('option', { name: /Pen 9/ }))
    fireEvent.click(screen.getByTestId('row-register'))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(vi.mocked(sowsApi.sowApi.create).mock.calls.map((c) => [c[0].tagId, c[0].pen])).toEqual([
      ['001', 'Pen 9'],
      ['002', 'Pen 9'],
    ])
  })

  it('one the server refuses stays in the list with why; the others are saved', async () => {
    vi.mocked(sowsApi.sowApi.create).mockImplementation(async (input) => {
      if (input.tagId === '002') throw new Error('This Sow ID already exists. Please use a different ID.')
      return { id: `id-${input.tagId}`, ...input } as never
    })
    const onDone = vi.fn()
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={onDone} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('register-way-inARow'))
    fireEvent.change(screen.getByTestId('row-from'), { target: { value: '001' } })
    fireEvent.change(screen.getByTestId('row-to'), { target: { value: '002' } })
    fireEvent.click(screen.getByTestId('row-see-list'))
    fireEvent.click(screen.getByTestId('row-register'))
    await waitFor(() => expect(screen.getByTestId('row-002').textContent).toContain('already exists'))
    expect(screen.queryByTestId('row-001')).toBeNull()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('boars too: ear tags in a row save as boars', async () => {
    vi.mocked(boarsApi.boarApi.create).mockImplementation(async (input) => ({ id: `b-${input.boarNumber}`, ...input }) as never)
    const onDone = vi.fn()
    withLanguage(<BoarRegistrationForm onSaved={vi.fn()} onDone={onDone} />)
    fireEvent.click(screen.getByText(en.registerMultiple))
    fireEvent.click(screen.getByTestId('register-way-inARow'))
    fireEvent.change(screen.getByTestId('row-from'), { target: { value: '1' } })
    fireEvent.change(screen.getByTestId('row-to'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('row-see-list'))
    expect(registerText()).toBe(fill('regRegisterNew', { n: 2, many: en.regManyBoars }))
    fireEvent.click(screen.getByTestId('row-register'))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(vi.mocked(boarsApi.boarApi.create).mock.calls.map((c) => c[0].boarNumber)).toEqual(['1', '2'])
  })
})
