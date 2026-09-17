import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { getMyProfile, updateMyProfile, type Language } from '../../lib/api/users'

interface LanguageSettingsModalProps {
  onClose: () => void
}

const LANGUAGES: { code: Language; name: string; nativeName: string }[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'tl', name: 'Tagalog', nativeName: 'Tagalog' },
]

// Figma Make `LanguageSettingsModal` — Phase 2: the picker persists to
// Firestore (via PATCH /api/users/me) instead of the prototype's
// localStorage, but selecting a language does NOT yet translate the rest of
// the app (that's Phase 3's app-wide i18n system). The modal's own title/
// subtitle still switch language live, exactly like the prototype.
export function LanguageSettingsModal({ onClose }: LanguageSettingsModalProps) {
  const [language, setLanguageState] = useState<Language>('en')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<Language | null>(null)

  useEffect(() => {
    let cancelled = false
    getMyProfile()
      .then((res) => {
        if (!cancelled) setLanguageState(res.user.language)
      })
      .catch(() => {
        // Best-effort — fall back to the "en" default already in state.
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleLanguageChange(code: Language) {
    if (code === language) {
      onClose()
      return
    }
    setSaving(code)
    try {
      await updateMyProfile({ language: code })
      setLanguageState(code)
      toast.success(
        code === 'en' ? 'Language changed to English' : 'Nabago ang wika sa Tagalog',
      )
      onClose()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not change your language.',
      )
    } finally {
      setSaving(null)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={language === 'en' ? 'Language Settings' : 'Setting ng Wika'}
    >
      <div className="space-y-3 p-6">
        <p className="mb-4 text-sm text-neutral-600">
          {language === 'en'
            ? 'Select your preferred language'
            : 'Piliin ang iyong gustong wika'}
        </p>

        {LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            disabled={loading || saving !== null}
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
