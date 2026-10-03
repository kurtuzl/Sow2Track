import { useLanguage } from '../../hooks/useLanguage'
import type { Language } from '../../lib/i18n/translations'

const OPTIONS: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'tl', label: 'TL' },
]

/**
 * Pre-auth language switcher (Login / Signup / Forgot Password). There is no
 * signed-in user yet on these screens, so `useLanguage().setLanguage` just
 * updates the device-local preference — the same shared language system,
 * not a second one (see `LanguageProvider`).
 */
export function LanguageToggle() {
  const { language, setLanguage } = useLanguage()

  return (
    <div className="flex justify-center gap-0.5 rounded-full border border-neutral-200/70 bg-white p-0.5 text-[11px] font-semibold shadow-sm shadow-emerald-950/10">
      {OPTIONS.map((option) => (
        <button
          key={option.code}
          type="button"
          onClick={() => void setLanguage(option.code)}
          className={`rounded-full px-2.5 py-1 transition-colors ${
            language === option.code
              ? 'bg-emerald-600 text-white'
              : 'text-neutral-500 hover:text-neutral-700'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
