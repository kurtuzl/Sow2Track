import { Link } from 'react-router-dom'
import type { Sow, SowStatus } from '../../lib/types'
import { formatDate } from '../../lib/dates'
import { useLanguage } from '../../hooks/useLanguage'
import type { TranslationKey } from '../../lib/i18n/translations'

// Status badge colours from the Figma Make prototype (`getStatusColor` in
// src/app/components/pages/SowProfile.tsx).
const STATUS_BADGE: Record<SowStatus, string> = {
  'In Gestation': 'bg-emerald-50 text-emerald-700',
  Open: 'bg-blue-50 text-blue-700',
}

const STATUS_LABEL_KEY: Record<SowStatus, TranslationKey> = {
  'In Gestation': 'inGestation',
  Open: 'openStatus',
}

export function SowCard({ sow }: { sow: Sow }) {
  const { t } = useLanguage()
  return (
    <Link
      to={`/sows/${sow.id}`}
      className="block rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h3 className="text-lg font-semibold text-neutral-900">{sow.tagId}</h3>
          <p className="text-sm text-neutral-600">{sow.breed || '—'}</p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            STATUS_BADGE[sow.status] ?? 'bg-neutral-50 text-neutral-700'
          }`}
        >
          {t(STATUS_LABEL_KEY[sow.status] ?? 'openStatus')}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="text-neutral-500">{t('registrationDate')}</div>
          <div className="font-medium text-neutral-900">{formatDate(sow.createdAt)}</div>
        </div>
        <div>
          <div className="text-neutral-500">{t('weight')}</div>
          <div className="font-medium text-neutral-900">
            {sow.weight ? `${sow.weight} kg` : '—'}
          </div>
        </div>
      </div>
    </Link>
  )
}
