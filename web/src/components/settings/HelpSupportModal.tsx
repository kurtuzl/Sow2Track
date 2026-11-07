import { useContext, useState } from 'react'
import { BookOpen, ChevronRight, ExternalLink, Lock, Mail, PlayCircle } from 'lucide-react'
import { TourContext } from '../../context/tour-context'
import { Modal } from '../ui/Modal'
import { UserGuideModal } from './UserGuideModal'
import { useLanguage } from '../../hooks/useLanguage'
import { SUPPORT_EMAIL } from '../../lib/support'

interface HelpSupportModalProps {
  onClose: () => void
}

/** A row's place in the opening animation (rows rise one after another). */
const rise = (step: number) => ({ animationDelay: `${120 + step * 40}ms` })

const rowClass =
  'guide-rise guide-tap flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4 text-left hover:border-neutral-300 hover:bg-neutral-50'

// Settings → Help & Support: the User Guide first, then how to reach the
// Sow2Track team (email, phone), and what to do if you can't log in.
export function HelpSupportModal({ onClose }: HelpSupportModalProps) {
  const { t } = useLanguage()
  const [showGuide, setShowGuide] = useState(false)
  // The guided tour (only inside the app, where it can open).
  const tour = useContext(TourContext)

  if (showGuide) return <UserGuideModal onBack={() => setShowGuide(false)} onClose={onClose} />

  return (
    <Modal open onClose={onClose} title={t('helpSupportTitle')}>
      <div className="space-y-3 p-6">
        <p className="guide-rise rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900" style={rise(0)}>
          {t('helpIntro')}
        </p>

        <h3 className="guide-rise pt-2 font-semibold text-neutral-900" style={rise(1)}>
          {t('helpGetStarted')}
        </h3>
        {tour && (
          <button
            type="button"
            data-testid="help-take-tour"
            onClick={() => {
              onClose()
              tour.openTour()
            }}
            className={`${rowClass} w-full`}
            style={rise(2)}
          >
            <span className="flex size-11 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
              <PlayCircle className="size-5 text-emerald-600" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-neutral-900">{t('tourRowLabel')}</span>
              <span className="block text-sm text-neutral-600">{t('tourRowDesc')}</span>
            </span>
            <ChevronRight className="size-5 flex-shrink-0 text-neutral-400" />
          </button>
        )}
        <button
          type="button"
          data-testid="help-user-guide"
          onClick={() => setShowGuide(true)}
          className={`${rowClass} w-full`}
          style={rise(2)}
        >
          <span className="flex size-11 flex-shrink-0 items-center justify-center rounded-full bg-amber-50">
            <BookOpen className="size-5 text-amber-600" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-neutral-900">{t('userGuideLabel')}</span>
            <span className="block text-sm text-neutral-600">{t('userGuideDesc')}</span>
          </span>
          <ChevronRight className="size-5 flex-shrink-0 text-neutral-400" />
        </button>

        <h3 className="guide-rise pt-2 font-semibold text-neutral-900" style={rise(3)}>
          {t('helpContactUs')}
        </h3>
        <a href={`mailto:${SUPPORT_EMAIL}`} className={rowClass} style={rise(4)}>
          <span className="flex size-11 flex-shrink-0 items-center justify-center rounded-full bg-blue-50">
            <Mail className="size-5 text-blue-600" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-neutral-900">{t('emailSupportLabel')}</span>
            <span className="block truncate text-sm text-emerald-700">{SUPPORT_EMAIL}</span>
          </span>
          <ExternalLink className="size-4 flex-shrink-0 text-neutral-400" />
        </a>

        <div className="guide-rise flex gap-2.5 rounded-xl bg-neutral-50 p-3.5 text-sm text-neutral-700" style={rise(6)}>
          <Lock className="mt-0.5 size-4 flex-shrink-0 text-neutral-500" aria-hidden="true" />
          <p className="leading-relaxed">
            <span className="font-semibold">{t('helpCantLoginTitle')}</span>{' '}
            {t('helpCantLoginWeb', { forgot: t('authForgotPassword') })}
          </p>
        </div>

        <p className="guide-rise border-t border-neutral-200 pt-4 text-center text-xs text-neutral-500" style={rise(7)}>
          {t('supportHoursFooter')}
        </p>
      </div>
    </Modal>
  )
}
