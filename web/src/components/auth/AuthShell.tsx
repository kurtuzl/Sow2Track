import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, LayoutGrid, Users } from 'lucide-react'
import { BrandMark } from '../BrandMark'
import { LanguageToggle } from './LanguageToggle'
import { AboutSow2TrackModal, type AboutTab } from './AboutSow2TrackModal'
import { useLanguage } from '../../hooks/useLanguage'

interface AuthShellProps {
  /** The card's title and the line under it. */
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  /** Extra classes for the card body (e.g. `text-center`). */
  cardClassName?: string
}

// The background photo and card come in once per visit; moving between
// Sign in / Create account / Reset only slides the card's content.
let shellShown = false

// Shared shell for every auth screen (Login, Sign Up, Forgot/Reset Password,
// Account rules): the pig-farm photo (`/pigBG.jpg`) as a fixed full-viewport
// background with the soft Sow2Track green tint, the language switch, and one
// white card — logo, title, the screen's form, then Features · Roles · How to
// use, which open "About Sow2Track".
export function AuthShell({ title, subtitle, children, cardClassName = '' }: AuthShellProps) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const [aboutTab, setAboutTab] = useState<AboutTab | null>(null)
  const [firstShow] = useState(() => !shellShown)
  useEffect(() => {
    shellShown = true
  }, [])
  // Language switches fade the card's words (not on first show).
  const [firstLanguage] = useState(language)
  const languageChanged = language !== firstLanguage

  return (
    <div className="relative min-h-screen">
      <div
        className={`fixed -inset-2 -z-10 bg-cover blur-[2px] brightness-95 ${firstShow ? 'auth-bg-in' : ''}`}
        style={{ backgroundImage: "url('/pigBG.jpg')", backgroundPosition: 'center 65%' }}
      />
      <div className="fixed inset-0 -z-10 bg-emerald-700/20" />

      <div className="flex min-h-screen flex-col items-center px-3 pb-10 pt-5 sm:px-4">
        <div className="flex w-full max-w-[1200px] justify-end">
          <LanguageToggle />
        </div>

        {/* Anchored at the same top on every screen, so the title never jumps. */}
        <div
          className={`mt-[clamp(24px,9vh,96px)] w-full max-w-[460px] overflow-hidden rounded-[20px] bg-white shadow-[0_0_0_1px_rgba(4,30,22,0.04),0_2px_4px_rgba(4,30,22,0.06),0_32px_64px_-24px_rgba(4,30,22,0.55)] sm:rounded-3xl ${firstShow ? 'auth-card-in' : ''}`}
        >
          <div className="px-5 pt-6 sm:px-8 sm:pt-8">
            <div key={language} className={languageChanged ? 'auth-lang-in' : 'auth-slide-in'}>
              <div className="mb-6 text-center">
                <BrandMark
                  size={56}
                  rounded="2xl"
                  withWordmark={false}
                  className="mx-auto mb-3.5 shadow-[0_1px_2px_rgba(2,44,34,0.12),0_0_0_1px_rgba(2,44,34,0.06)]"
                />
                <h1 className="text-2xl font-bold tracking-tight text-neutral-900">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-neutral-600">{subtitle}</p>}
              </div>
              <div className={cardClassName}>{children}</div>
            </div>
          </div>

          {/* Features · Roles · How to use */}
          <nav
            aria-label={t('aboutAppTitle')}
            className="mt-6 flex flex-wrap justify-center gap-1 border-t border-neutral-100 bg-neutral-50 px-4 py-2.5"
          >
            {(
              [
                { tab: 'features', icon: LayoutGrid, label: t('aboutTabFeatures') },
                { tab: 'roles', icon: Users, label: t('aboutTabRoles') },
                { tab: 'howto', icon: BookOpen, label: t('aboutTabHowTo') },
              ] as const
            ).map(({ tab, icon: Icon, label }) => (
              <button
                key={tab}
                type="button"
                onClick={() => setAboutTab(tab)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-neutral-700 transition-colors duration-150 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
              >
                <Icon className="size-[15px] text-emerald-600" aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {aboutTab && (
        <AboutSow2TrackModal
          openTab={aboutTab}
          onClose={() => setAboutTab(null)}
          onGetStarted={() => navigate('/signup')}
        />
      )}
    </div>
  )
}
