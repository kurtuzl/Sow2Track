import { Link } from 'react-router-dom'
import type { Boar } from '../../lib/types'
import { formatDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'

interface BoarCardProps {
  boar: Boar
  /** Total breeding attempts recorded against this boar. */
  attemptCount: number
}

// Mirrors the boar card on the Figma Make Sow & Boar Management screen
// (`src/app/components/pages/SowProfile.tsx`, Boars tab).
export function BoarCard({ boar, attemptCount }: BoarCardProps) {
  const { t } = useLanguage()
  return (
    <Link
      to={`/boars/${boar.id}`}
      className="block rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-semibold text-neutral-900">
            {boar.boarNumber}
          </h3>
          <p className="text-sm text-neutral-600">{boar.breed || '—'}</p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
          {t(attemptCount === 1 ? 'attemptCountOne' : 'attemptCountMany', { n: attemptCount })}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="text-neutral-500">{t('registrationDate')}</div>
          <div className="font-medium text-neutral-900">
            {formatDate(boar.registrationDate)}
          </div>
        </div>
        <div>
          <div className="text-neutral-500">{t('weight')}</div>
          <div className="font-medium text-neutral-900">
            {boar.weight ? `${boar.weight} kg` : '—'}
          </div>
        </div>
      </div>

      {boar.notes && (
        <div className="mt-3 border-t border-neutral-100 pt-3 text-sm">
          <span className="text-neutral-500">{t('notesInline')}</span>
          <span className="text-neutral-700">{boar.notes}</span>
        </div>
      )}
    </Link>
  )
}
