import { useLanguage } from '../../hooks/useLanguage'
import type { Language } from '../../lib/i18n/translations'

const OPTIONS: { code: Language; label: string; name: string }[] = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'tl', label: 'TL', name: 'Tagalog' },
]

/**
 * Pre-auth language switcher (Login / Signup / Forgot Password). There is no
 * signed-in user yet on these screens, so `useLanguage().setLanguage` just
 * updates the device-local preference — the same shared language system,
 * not a second one (see `LanguageProvider`). The green pill slides to the
 * picked language.
 */
export function LanguageToggle() {
  const { language, t, setLanguage } = useLanguage()
  const index = Math.max(0, OPTIONS.findIndex((o) => o.code === language))

  return (
    <div
      role="group"
      aria-label={t('language')}
      className="relative grid grid-cols-[44px_44px] rounded-full bg-white/95 p-[3px] shadow-[0_2px_10px_rgba(4,30,22,0.25)]"
    >
      <span
        aria-hidden="true"
        className="absolute bottom-[3px] left-[3px] top-[3px] w-[44px] rounded-full bg-emerald-600 transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(${index * 44}px)` }}
      />
      {OPTIONS.map((option) => (
        <button
          key={option.code}
          type="button"
          aria-label={option.name}
          aria-pressed={language === option.code}
          onClick={() => void setLanguage(option.code)}
          className={`relative h-[30px] rounded-full text-xs font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
            language === option.code ? 'text-white' : 'text-neutral-600 hover:text-neutral-900'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
