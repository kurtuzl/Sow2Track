// Phase 2 (Caretaker Access redesign) — Farrowing permission toggle tests.
// Same conventions as NotificationSettingsModal.test.tsx: vitest +
// @testing-library/react, the real LanguageContext `t` function (reading the
// actual EN translations), and caretakerApi mocked at the module boundary.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { CaretakerDetailModal } from './CaretakerDetailModal'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as caretakersApi from '../../lib/api/caretakers'
import type { Caretaker, Sow } from '../../lib/types'

vi.mock('../../lib/api/caretakers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/caretakers')>()
  return {
    ...actual,
    caretakerApi: {
      ...actual.caretakerApi,
      setFarrowingPermission: vi.fn(),
    },
  }
})

const CARETAKER: Caretaker = {
  id: 'c1',
  farmId: 'farm-1',
  ownerId: 'owner-1',
  email: 'maria@example.com',
  name: 'Maria',
  status: 'active',
  leaveRequest: null,
  invitedAt: null,
  joinedAt: '2026-01-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  canRecordFarrowing: false,
}

const ASSIGNED_SOW: Sow = {
  id: 's1',
  tagId: 'S-001',
  breed: 'Yorkshire',
  weight: '150kg',
  status: 'In Gestation',
  notes: '',
  previousGestationDays: null,
  archived: false,
  assignedTo: 'c1',
  farmId: 'farm-1',
  createdAt: '2026-01-01T00:00:00.000Z',
}

function renderModal(overrides: Partial<Caretaker> = {}, sows: Sow[] = []) {
  const value = {
    language: 'en' as const,
    setLanguage: vi.fn(async () => {}),
    t: (key: TranslationKey, values?: Record<string, string | number>) => {
      const template = translations.en[key] ?? key
      return values ? formatTranslation(template, values) : template
    },
  }
  const onPermissionChanged = vi.fn()
  const onAssignSows = vi.fn()
  const utils = render(
    <LanguageContext.Provider value={value}>
      <CaretakerDetailModal
        caretaker={{ ...CARETAKER, ...overrides }}
        sows={sows}
        tasks={[]}
        onClose={vi.fn()}
        onTaskChanged={vi.fn()}
        onTaskDeleted={vi.fn()}
        onAssignSows={onAssignSows}
        onAssignTask={vi.fn()}
        onCreateTask={vi.fn()}
        onRemove={vi.fn()}
        onPermissionChanged={onPermissionChanged}
      />
    </LanguageContext.Provider>,
  )
  return { ...utils, onPermissionChanged, onAssignSows }
}

function farrowingSwitch() {
  // The Farrowing switch is the only `role="switch"` this modal renders
  // (Health Assessment is a static "Allowed" badge, never a toggle).
  return screen.getByRole('switch')
}

beforeEach(() => {
  vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockReset()
})

afterEach(() => {
  cleanup()
})

describe('CaretakerDetailModal — Farrowing permission', () => {
  it('renders Farrowing as enabled when canRecordFarrowing is true', () => {
    renderModal({ canRecordFarrowing: true })
    expect(farrowingSwitch().getAttribute('aria-checked')).toBe('true')
  })

  it('renders Farrowing as disabled when canRecordFarrowing is false', () => {
    renderModal({ canRecordFarrowing: false })
    expect(farrowingSwitch().getAttribute('aria-checked')).toBe('false')
  })

  it('turning Farrowing ON sends PATCH .../farrowing-permission with canRecordFarrowing: true', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockResolvedValue({
      ...CARETAKER,
      canRecordFarrowing: true,
    })
    renderModal({ canRecordFarrowing: false })

    fireEvent.click(farrowingSwitch())

    await waitFor(() =>
      expect(caretakersApi.caretakerApi.setFarrowingPermission).toHaveBeenCalledWith('c1', true),
    )
  })

  it('turning Farrowing OFF sends PATCH .../farrowing-permission with canRecordFarrowing: false', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockResolvedValue({
      ...CARETAKER,
      canRecordFarrowing: false,
    })
    renderModal({ canRecordFarrowing: true })

    fireEvent.click(farrowingSwitch())

    await waitFor(() =>
      expect(caretakersApi.caretakerApi.setFarrowingPermission).toHaveBeenCalledWith('c1', false),
    )
  })

  it('a successful API response updates the displayed state', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockResolvedValue({
      ...CARETAKER,
      canRecordFarrowing: true,
    })
    renderModal({ canRecordFarrowing: false })

    fireEvent.click(farrowingSwitch())

    await waitFor(() => expect(farrowingSwitch().getAttribute('aria-checked')).toBe('true'))
  })

  it('a failed API request restores the previous toggle state', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockRejectedValue(
      new Error('network error'),
    )
    renderModal({ canRecordFarrowing: false })

    fireEvent.click(farrowingSwitch())
    // Optimistically flips immediately...
    expect(farrowingSwitch().getAttribute('aria-checked')).toBe('true')

    // ...then reverts once the rejection resolves.
    await waitFor(() => expect(farrowingSwitch().getAttribute('aria-checked')).toBe('false'))
  })

  it('does not send a duplicate request while one is already pending', async () => {
    let resolvePromise: (value: Caretaker) => void = () => {}
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = resolve
      }),
    )
    renderModal({ canRecordFarrowing: false })

    const toggle = farrowingSwitch()
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    fireEvent.click(toggle);

    expect(caretakersApi.caretakerApi.setFarrowingPermission).toHaveBeenCalledTimes(1)
    expect(toggle.hasAttribute('disabled')).toBe(true)

    resolvePromise({ ...CARETAKER, canRecordFarrowing: true })
    await waitFor(() => expect(toggle.hasAttribute('disabled')).toBe(false))
  })

  it('the assigned sow list is unchanged after a Farrowing permission change', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockResolvedValue({
      ...CARETAKER,
      canRecordFarrowing: true,
    })
    renderModal({ canRecordFarrowing: false }, [ASSIGNED_SOW])

    expect(screen.getByText('S-001')).toBeTruthy()
    fireEvent.click(farrowingSwitch())
    await waitFor(() => expect(farrowingSwitch().getAttribute('aria-checked')).toBe('true'))
    expect(screen.getByText('S-001')).toBeTruthy()
  })

  it('turning Farrowing OFF never calls onAssignSows (no sow is unassigned)', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockResolvedValue({
      ...CARETAKER,
      canRecordFarrowing: false,
    })
    const { onAssignSows } = renderModal({ canRecordFarrowing: true }, [ASSIGNED_SOW])

    fireEvent.click(farrowingSwitch())
    await waitFor(() => expect(farrowingSwitch().getAttribute('aria-checked')).toBe('false'))

    expect(onAssignSows).not.toHaveBeenCalled()
    expect(screen.getByText('S-001')).toBeTruthy()
  })

  it('turning Farrowing ON never calls onAssignSows (no sow is assigned)', async () => {
    vi.mocked(caretakersApi.caretakerApi.setFarrowingPermission).mockResolvedValue({
      ...CARETAKER,
      canRecordFarrowing: true,
    })
    const { onAssignSows } = renderModal({ canRecordFarrowing: false }, [])

    fireEvent.click(farrowingSwitch())
    await waitFor(() => expect(farrowingSwitch().getAttribute('aria-checked')).toBe('true'))

    expect(onAssignSows).not.toHaveBeenCalled()
  })

  it('does not display Assisted Farrowing as a permission', () => {
    renderModal()
    expect(screen.queryByText(/assisted farrowing/i)).toBeNull()
  })
})
