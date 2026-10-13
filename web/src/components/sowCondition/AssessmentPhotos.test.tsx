// Lists send only an assessment's photo count; the photos load when it's shown.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { AssessmentPhotos } from './AssessmentPhotos'
import { LanguageContext } from '../../context/language-context'
import { translations, formatTranslation, type TranslationKey } from '../../lib/i18n/translations'
import * as api from '../../lib/api/healthAssessments'

vi.mock('../../lib/api/healthAssessments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api/healthAssessments')>()
  return { ...actual, healthAssessmentApi: { ...actual.healthAssessmentApi, photos: vi.fn() } }
})
afterEach(cleanup)

const t = (key: TranslationKey, values?: Record<string, string | number>) => {
  const template = translations.en[key] ?? key
  return values ? formatTranslation(template, values) : template
}
const renderPhotos = (a: { id: string; photos: string[]; photoCount?: number }) =>
  render(
    <LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(async () => {}), t }}>
      <AssessmentPhotos assessment={a} labelClassName="" gridClassName="" tileClassName="" />
    </LanguageContext.Provider>,
  )

describe('AssessmentPhotos', () => {
  it('loads the photos when the list only sent a count', async () => {
    vi.mocked(api.healthAssessmentApi.photos).mockResolvedValue(['data:image/jpeg;base64,A', 'data:image/jpeg;base64,B'])
    renderPhotos({ id: 'a1', photos: [], photoCount: 2 })
    expect(screen.getAllByTestId('assessment-photo-loading')).toHaveLength(2)
    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(2))
    expect(api.healthAssessmentApi.photos).toHaveBeenCalledWith('a1')
  })

  it('uses photos it already has; nothing when there are none', () => {
    vi.mocked(api.healthAssessmentApi.photos).mockReset()
    renderPhotos({ id: 'a2', photos: ['data:image/jpeg;base64,A'] })
    expect(screen.getAllByRole('img')).toHaveLength(1)
    cleanup()
    renderPhotos({ id: 'a3', photos: [], photoCount: 0 })
    expect(screen.queryByTestId('assessment-photos')).toBeNull()
    expect(api.healthAssessmentApi.photos).not.toHaveBeenCalled()
  })
})
