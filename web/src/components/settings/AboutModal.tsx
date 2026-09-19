import { Mail, Phone } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { BrandMark } from '../BrandMark'
import { useLanguage } from '../../hooks/useLanguage'

interface AboutModalProps {
  onClose: () => void
}

// Figma Make `About` panel, scoped to Phase 1: uses the existing `BrandMark`
// in place of the Figma prototype's unavailable raw logo asset, a fixed
// "1.0.0" version matching the mobile app's real `pubspec.yaml` version — no
// new dependency added just to read a version number — and the Figma's
// "Contact Support" section without inventing its placeholder email/phone.
export function AboutModal({ onClose }: AboutModalProps) {
  const { t } = useLanguage()
  return (
    <Modal open onClose={onClose} title={t('aboutTitle')}>
      <div className="space-y-6 p-6">
        <div className="text-center">
          <div className="mb-4 flex justify-center">
            <BrandMark size={64} rounded="2xl" withWordmark={false} />
          </div>
          <h3 className="text-xl font-bold text-neutral-900">Sow2Track</h3>
          <p className="mt-1 text-neutral-600">{t('versionLabel', { v: '1.0.0' })}</p>
        </div>

        <div className="rounded-xl bg-neutral-50 p-4">
          <p className="text-center text-sm text-neutral-700">{t('aboutDescription')}</p>
        </div>

        <div className="space-y-3">
          <h4 className="font-semibold text-neutral-900">{t('contactSupportTitle')}</h4>
          <div className="space-y-2">
            <div className="flex items-center gap-3 text-sm">
              <Mail className="size-5 text-emerald-600" />
              <span className="text-neutral-700">
                {t('contactSystemAdministrator')}
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Phone className="size-5 text-emerald-600" />
              <span className="text-neutral-700">
                {t('contactSystemAdministrator')}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-200 pt-4">
          <p className="text-center text-xs text-neutral-500">{t('copyrightNotice')}</p>
        </div>
      </div>
    </Modal>
  )
}
