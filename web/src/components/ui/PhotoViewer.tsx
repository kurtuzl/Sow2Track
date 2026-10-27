import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'

interface Props {
  photos: string[]
  /** The one tapped. */
  start: number
  onClose: () => void
}

/** A photo, big, on a dark background: ✕ (or the dark area, or Esc) closes;
 *  ‹ › (or the arrow keys) go between photos, with "1 of 3" under it. */
export function PhotoViewer({ photos, start, onClose }: Props) {
  const { t } = useLanguage()
  const [i, setI] = useState(start)
  const total = photos.length

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
      if (e.key === 'ArrowRight') setI((n) => Math.min(total - 1, n + 1))
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose, total])

  const round =
    'grid place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 disabled:cursor-default disabled:opacity-25'
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      data-testid="photo-viewer"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3.5 bg-[rgba(10,12,11,0.92)] px-4 py-6 anim-fade"
    >
      <button type="button" onClick={onClose} aria-label={t('close')} className={`${round} absolute right-4 top-4 size-10`}>
        <X className="size-5" />
      </button>
      {total > 1 && (
        <>
          <button
            type="button"
            onClick={() => setI((n) => Math.max(0, n - 1))}
            disabled={i === 0}
            aria-label={t('photoPrevious')}
            className={`${round} absolute left-3 top-1/2 size-11 -translate-y-1/2`}
          >
            <ChevronLeft className="size-6" />
          </button>
          <button
            type="button"
            onClick={() => setI((n) => Math.min(total - 1, n + 1))}
            disabled={i === total - 1}
            aria-label={t('photoNext')}
            className={`${round} absolute right-3 top-1/2 size-11 -translate-y-1/2`}
          >
            <ChevronRight className="size-6" />
          </button>
        </>
      )}
      <img
        src={photos[i]}
        alt={t('assessmentPhotoAlt', { n: i + 1 })}
        className="max-h-[70vh] w-auto max-w-[min(520px,100%)] rounded-xl object-contain"
      />
      {total > 1 && (
        <div className="text-[13px] text-neutral-200" data-testid="photo-viewer-count">
          {t('photoCountOf', { n: i + 1, total })}
        </div>
      )}
    </div>,
    document.body,
  )
}
