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
      className="relative grid grid-cols-2 rounded-full bg-white/85 p-[2px] shadow-[0_2px_8px_rgba(0,0,0,0.12)]"
    >
      <span
        aria-hidden="true"
        className="absolute bottom-[2px] left-[2px] top-[2px] w-[calc(50%-2px)] rounded-full bg-emerald-600 shadow-[0_1px_3px_rgba(0,0,0,0.15)] transition-transform duration-[350ms] ease-[cubic-bezier(.2,.8,.2,1)]"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {OPTIONS.map((option) => (
        <button
          key={option.code}
          type="button"
          aria-label={option.name}
          aria-pressed={language === option.code}
          onClick={() => void setLanguage(option.code)}
          className={`relative min-w-[2.2em] rounded-full px-[11px] py-[5px] text-[10.5px] font-bold transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
            language === option.code ? 'text-white' : 'text-neutral-600 hover:text-neutral-900'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
