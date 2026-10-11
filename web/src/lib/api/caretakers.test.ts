// Care Planning switch — the request sent to the server. apiRequest
// JSON-encodes the body itself, so the body must be the plain object (a
// pre-encoded string is rejected by the server as invalid JSON).

import { describe, it, expect, vi } from 'vitest'
import { apiRequest } from './client'
import { caretakerApi } from './caretakers'

vi.mock('./client', () => ({ apiRequest: vi.fn() }))

describe('caretakerApi.setCarePermission', () => {
  it('PATCHes /care-permission with { canManageCare } as an object', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ caretaker: { id: 'c1', canManageCare: true } })
    const result = await caretakerApi.setCarePermission('c1', true)
    expect(apiRequest).toHaveBeenCalledWith('/api/caretakers/c1/care-permission', {
      method: 'PATCH',
      body: { canManageCare: true },
    })
    expect(result).toEqual({ id: 'c1', canManageCare: true })
  })
})
