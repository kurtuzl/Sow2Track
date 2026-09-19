import { Book, Mail, Phone } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { useLanguage } from '../../hooks/useLanguage'

interface HelpSupportModalProps {
  onClose: () => void
}

// Figma Make `HelpSupportModal`, restored to match its sectioned layout —
// Contact Methods, Resources, support hours — without inventing the
// prototype's placeholder email/phone: those rows point to "Contact your
// system administrator" instead, and the Resources row is informational
// only (no real User Guide destination exists in the project, so it isn't a
// clickable action).
export function HelpSupportModal({ onClose }: HelpSupportModalProps) {
  const { t } = useLanguage()
  return (
    <Modal open onClose={onClose} title={t('helpSupportTitle')}>
      <div className="space-y-6 p-6">
        <div className="rounded-xl bg-emerald-50 p-4">
          <p className="text-sm text-emerald-900">{t('helpIntro')}</p>
        </div>

        <div className="space-y-4">
          <h3 className="font-semibold text-neutral-900">{t('contactMethodsTitle')}</h3>

          <div className="flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-blue-50">
              <Mail className="size-6 text-blue-600" />
            </div>
            <div className="flex-1">
              <div className="font-medium text-neutral-900">{t('emailSupportLabel')}</div>
              <div className="text-sm text-neutral-600">
                {t('contactSystemAdministrator')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50">
              <Phone className="size-6 text-emerald-600" />
            </div>
            <div className="flex-1">
              <div className="font-medium text-neutral-900">{t('phoneSupportLabel')}</div>
              <div className="text-sm text-neutral-600">
                {t('contactSystemAdministrator')}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="font-semibold text-neutral-900">{t('resourcesTitle')}</h3>

          <div className="flex items-center gap-4 rounded-xl border border-neutral-200 bg-white p-4">
            <div className="flex size-12 flex-shrink-0 items-center justify-center rounded-full bg-amber-50">
              <Book className="size-6 text-amber-600" />
            </div>
            <div className="flex-1">
              <div className="font-medium text-neutral-900">{t('userGuideLabel')}</div>
              <div className="text-sm text-neutral-600">
                {t('documentationNotAvailable')}
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-200 pt-4">
          <p className="text-center text-xs text-neutral-500">{t('supportHoursFooter')}</p>
        </div>
      </div>
    </Modal>
  )
}
