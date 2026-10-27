import { useEffect, useState } from 'react'
import { useLanguage } from '../../hooks/useLanguage'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import type { HealthAssessment } from '../../lib/types'
import { PhotoViewer } from '../ui/PhotoViewer'

interface AssessmentPhotosProps {
  assessment: Pick<HealthAssessment, 'id' | 'photos' | 'photoCount'>
  labelClassName: string
  gridClassName: string
  tileClassName: string
  /** The label with the count on its right instead of "(2)". */
  splitCount?: boolean
}

/** An assessment's photos. Lists send only how many there are (photos are
 *  the heaviest part of an assessment), so they load here when it's shown. */
export function AssessmentPhotos({
  assessment,
  labelClassName,
  gridClassName,
  tileClassName,
  splitCount = false,
}: AssessmentPhotosProps) {
  const { t } = useLanguage()
  const count = assessment.photos.length || assessment.photoCount || 0
  const [loaded, setLoaded] = useState<string[] | null>(null)
  const [openAt, setOpenAt] = useState<number | null>(null)
  const needsLoad = assessment.photos.length === 0 && count > 0

  useEffect(() => {
    if (!needsLoad) return
    let alive = true
    healthAssessmentApi
      .photos(assessment.id)
      .then((photos) => alive && setLoaded(photos))
      .catch(() => alive && setLoaded([]))
    return () => {
      alive = false
    }
  }, [assessment.id, needsLoad])

  if (count === 0) return null
  const photos = assessment.photos.length > 0 ? assessment.photos : loaded

  return (
    <div data-testid="assessment-photos">
      {splitCount ? (
        // "PHOTOS ……… 2" (the check window).
        <div className={labelClassName}>
          <span>{t('photosLabel')}</span>
          <span>{count}</span>
        </div>
      ) : (
        <div className={labelClassName}>{t('photosCountParen', { n: count })}</div>
      )}
      <div className={gridClassName}>
        {photos === null
          ? Array.from({ length: count }, (_, i) => (
              <div key={i} data-testid="assessment-photo-loading" className={`${tileClassName} animate-pulse`} />
            ))
          : photos.map((photo, i) => (
              // Tap: big, in the photo viewer.
              <button
                key={i}
                type="button"
                data-testid="assessment-photo"
                onClick={() => setOpenAt(i)}
                aria-label={t('openPhoto', { n: i + 1 })}
                className={`${tileClassName} cursor-zoom-in p-0 transition hover:ring-2 hover:ring-emerald-600 hover:ring-offset-2`}
              >
                <img src={photo} alt={t('assessmentPhotoAlt', { n: i + 1 })} className="h-full w-full object-cover" />
              </button>
            ))}
      </div>
      {photos && openAt !== null && <PhotoViewer photos={photos} start={openAt} onClose={() => setOpenAt(null)} />}
    </div>
  )
}
