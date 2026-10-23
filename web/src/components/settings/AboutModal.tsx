import { Mail, Users } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { BrandMark } from '../BrandMark'
import { useLanguage } from '../../hooks/useLanguage'
import { MADE_BY, SUPPORT_EMAIL } from '../../lib/support'

interface AboutModalProps {
  onClose: () => void
}

/** A part's place in the opening animation (parts rise one after another). */
const rise = (step: number) => ({ animationDelay: `${120 + step * 40}ms` })

// Settings → About: the app, its version (the phone's pubspec.yaml version),
// who uses what, how to reach the team, and who made it.
export function AboutModal({ onClose }: AboutModalProps) {
  const { t } = useLanguage()
  return (
    <Modal open onClose={onClose} title={t('aboutTitle')} animated>
      <div className="space-y-5 p-6">
        <div className="text-center">
          <div className="guide-rise mb-4 flex justify-center" style={rise(0)}>
            <BrandMark size={72} rounded="2xl" withWordmark={false} />
          </div>
          <h3 className="guide-rise text-xl font-bold text-neutral-900" style={rise(1)}>
            Sow2Track
          </h3>
          <p className="guide-rise mt-1 text-sm text-neutral-600" style={rise(2)}>
            {t('versionLabel', { v: '1.0.0' })}
          </p>
        </div>

        <p className="guide-rise rounded-xl bg-neutral-50 p-4 text-center text-sm leading-relaxed text-neutral-700" style={rise(3)}>
          {t('aboutDescription')}
        </p>

        <div className="guide-rise grid grid-cols-2 gap-2.5" style={rise(4)}>
          {[
            ['aboutOwnerLabel', 'aboutOwnerPlatforms'],
            ['aboutCaretakerLabel', 'aboutCaretakerPlatforms'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-neutral-200 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                {t(label as 'aboutOwnerLabel')}
              </p>
              <p className="mt-1 text-sm text-neutral-900">{t(value as 'aboutOwnerPlatforms')}</p>
            </div>
          ))}
        </div>

        <div className="guide-rise space-y-1" style={rise(5)}>
          <h4 className="font-semibold text-neutral-900">{t('contactSupportTitle')}</h4>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="flex min-h-11 items-center gap-3 text-sm text-emerald-700 hover:text-emerald-800"
          >
            <Mail className="size-5 text-emerald-600" />
            {SUPPORT_EMAIL}
          </a>
          <p className="flex min-h-11 items-center gap-3 text-sm text-neutral-700">
            <Users className="size-5 text-emerald-600" />
            {t('aboutMadeBy', { name: MADE_BY })}
          </p>
        </div>

        <p className="guide-rise border-t border-neutral-200 pt-4 text-center text-xs text-neutral-500" style={rise(6)}>
          {t('copyrightNotice')}
        </p>
      </div>
    </Modal>
  )
}
