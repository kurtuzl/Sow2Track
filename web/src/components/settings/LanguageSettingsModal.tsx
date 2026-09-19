import { useState } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { useLanguage } from '../../hooks/useLanguage'
import type { Language } from '../../lib/i18n/translations'

interface LanguageSettingsModalProps {
  onClose: () => void
}

const LANGUAGES: { code: Language; name: string; nativeName: string }[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'tl', name: 'Tagalog', nativeName: 'Tagalog' },
]

// Figma Make `LanguageSettingsModal` — Phase 3a: routes through the shared
// `LanguageProvider` (immediate app-wide effect + Firestore persistence via
// the unchanged Phase 2 contract) instead of its own local fetch/save.
export function LanguageSettingsModal({ onClose }: LanguageSettingsModalProps) {
  const { language, setLanguage, t } = useLanguage()
  const [saving, setSaving] = useState<Language | null>(null)

  async function handleLanguageChange(code: Language) {
    if (code === language) {
      onClose()
      return
    }
    setSaving(code)
    try {
      await setLanguage(code)
      toast.success(
        code === 'en' ? t('languageChangedToEnglish') : t('languageChangedToTagalog'),
      )
      onClose()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('couldNotChangeLanguage'),
      )
    } finally {
      setSaving(null)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('languageSettings')}>
      <div className="space-y-3 p-6">
        <p className="mb-4 text-sm text-neutral-600">{t('selectLanguage')}</p>

        {LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            disabled={saving !== null}
            onClick={() => handleLanguageChange(lang.code)}
            className={`flex w-full items-center justify-between rounded-xl border-2 p-4 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              language === lang.code
                ? 'border-emerald-600 bg-emerald-50'
                : 'border-neutral-200 hover:border-neutral-300'
            }`}
          >
            <div className="text-left">
              <div className="font-medium text-neutral-900">{lang.name}</div>
              <div className="text-sm text-neutral-600">{lang.nativeName}</div>
            </div>
            {language === lang.code && (
              <Check className="size-5 flex-shrink-0 text-emerald-600" />
            )}
          </button>
        ))}
      </div>
    </Modal>
  )
}
