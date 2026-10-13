import { useEffect, useState } from 'react'
import { useLanguage } from '../../hooks/useLanguage'
import { healthAssessmentApi } from '../../lib/api/healthAssessments'
import type { HealthAssessment } from '../../lib/types'

interface AssessmentPhotosProps {
  assessment: Pick<HealthAssessment, 'id' | 'photos' | 'photoCount'>
  labelClassName: string
  gridClassName: string
  tileClassName: string
}

/** An assessment's photos. Lists send only how many there are (photos are
 *  the heaviest part of an assessment), so they load here when it's shown. */
export function AssessmentPhotos({ assessment, labelClassName, gridClassName, tileClassName }: AssessmentPhotosProps) {
  const { t } = useLanguage()
  const count = assessment.photos.length || assessment.photoCount || 0
  const [loaded, setLoaded] = useState<string[] | null>(null)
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
      <div className={labelClassName}>{t('photosCountParen', { n: count })}</div>
      <div className={gridClassName}>
        {photos === null
          ? Array.from({ length: count }, (_, i) => (
              <div key={i} data-testid="assessment-photo-loading" className={`${tileClassName} animate-pulse`} />
            ))
          : photos.map((photo, i) => (
              <div key={i} className={tileClassName}>
                <img src={photo} alt={t('assessmentPhotoAlt', { n: i + 1 })} className="h-full w-full object-cover" />
              </div>
            ))}
      </div>
    </div>
  )
}
