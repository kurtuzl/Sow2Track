// How a sow / boar is identified: pick the way first (ear tag, ear notch, name
// or looks), then the ID box asks for the right thing; pen / cage is optional.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import { SowRegistrationForm } from '../../pages/sows/SowRegistrationForm'
import { BoarRegistrationForm } from '../../pages/sows/BoarRegistrationForm'
import { IdTypeBadge } from './IdentificationFields'
import * as sowsApi from '../../lib/api/sows'
import * as boarsApi from '../../lib/api/boars'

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
afterEach(cleanup)

function withLanguage(ui: ReactNode) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    values ? formatTranslation(en[key] ?? key, values) : (en[key] ?? key)
  return render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>{ui}</LanguageContext.Provider>,
  )
}

describe('Add Sow — how she is identified', () => {
  it('nothing chosen yet: the ID box waits, and that is what is still needed', () => {
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    expect(screen.getByText(en.idHowSow)).toBeTruthy()
    expect((screen.getByPlaceholderText(en.idPickFirst) as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByText(new RegExp(en.idTypeStillNeeded))).toBeTruthy()
  })

  it('the box asks for the right thing: tag number / notch number / name (+ how she looks)', () => {
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    fireEvent.click(screen.getByTestId('id-type-ear_tag'))
    expect(screen.getByLabelText(en.idLabelEarTag)).toBeTruthy()
    expect(screen.getByText(en.idHintEarTag)).toBeTruthy()
    expect(screen.queryByText(en.idLooksSow)).toBeNull()
    fireEvent.click(screen.getByTestId('id-type-ear_notch'))
    expect(screen.getByLabelText(en.idLabelEarNotch)).toBeTruthy()
    fireEvent.click(screen.getByTestId('id-type-name'))
    expect(screen.getByLabelText(en.idLabelName)).toBeTruthy()
    expect(screen.getByText(en.idLooksSow)).toBeTruthy()
  })

  it('saves the way, the ID, how she looks (name only) and her pen', async () => {
    vi.mocked(sowsApi.sowApi.create).mockResolvedValue({ id: 's1', tagId: 'Bebang' } as never)
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    fireEvent.click(screen.getByTestId('id-type-name'))
    fireEvent.change(screen.getByLabelText(en.idLabelName), { target: { value: ' Bebang ' } })
    fireEvent.change(screen.getByPlaceholderText(en.idLooksPlaceholder), { target: { value: 'black, white spot' } })
    fireEvent.change(screen.getByPlaceholderText(en.penPlaceholder), { target: { value: 'Pen 3' } })
    fireEvent.click(screen.getByRole('button', { name: en.addSow }))
    await waitFor(() => expect(sowsApi.sowApi.create).toHaveBeenCalled())
    expect(vi.mocked(sowsApi.sowApi.create).mock.calls[0][0]).toMatchObject({
      tagId: 'Bebang',
      idType: 'name',
      looks: 'black, white spot',
      pen: 'Pen 3',
    })
  })

  it('an ear tag: no "how she looks" saved', async () => {
    vi.mocked(sowsApi.sowApi.create).mockReset().mockResolvedValue({ id: 's2', tagId: '105' } as never)
    withLanguage(<SowRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    fireEvent.click(screen.getByTestId('id-type-name'))
    fireEvent.change(screen.getByPlaceholderText(en.idLooksPlaceholder), { target: { value: 'black' } })
    fireEvent.click(screen.getByTestId('id-type-ear_tag'))
    fireEvent.change(screen.getByLabelText(en.idLabelEarTag), { target: { value: '105' } })
    fireEvent.click(screen.getByRole('button', { name: en.addSow }))
    await waitFor(() => expect(sowsApi.sowApi.create).toHaveBeenCalled())
    expect(vi.mocked(sowsApi.sowApi.create).mock.calls[0][0]).toMatchObject({ tagId: '105', idType: 'ear_tag', looks: '' })
  })
})

describe('Add Boar — same choices', () => {
  it('"How do you identify him?" and an ear notch is saved', async () => {
    vi.mocked(boarsApi.boarApi.create).mockResolvedValue({ id: 'b1', boarNumber: '23-4' } as never)
    withLanguage(<BoarRegistrationForm onSaved={vi.fn()} onDone={vi.fn()} />)
    expect(screen.getByText(en.idHowBoar)).toBeTruthy()
    fireEvent.click(screen.getByTestId('id-type-ear_notch'))
    fireEvent.change(screen.getByLabelText(en.idLabelEarNotch), { target: { value: '23-4' } })
    fireEvent.click(screen.getByRole('button', { name: `${en.add} ${en.boar}` }))
    await waitFor(() => expect(boarsApi.boarApi.create).toHaveBeenCalled())
    expect(vi.mocked(boarsApi.boarApi.create).mock.calls[0][0]).toMatchObject({ boarNumber: '23-4', idType: 'ear_notch' })
  })
})

describe('IdTypeBadge', () => {
  it('"Ear tag · Pen 3"; nothing when neither is set', () => {
    withLanguage(<IdTypeBadge kind="sow" type="ear_tag" pen="3" />)
    expect(screen.getByTestId('id-type-badge').textContent).toContain(en.idTypeEarTag)
    expect(screen.getByTestId('id-type-badge').textContent).toContain(formatTranslation(en.penShort, { pen: '3' }))
    cleanup()
    withLanguage(<IdTypeBadge kind="sow" type={null} pen="" />)
    expect(screen.queryByTestId('id-type-badge')).toBeNull()
  })
})
