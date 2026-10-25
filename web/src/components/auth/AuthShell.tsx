import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ChevronLeft, LayoutGrid, Users } from 'lucide-react'
import { LanguageToggle } from './LanguageToggle'
import { AboutSow2TrackModal, type AboutTab } from './AboutSow2TrackModal'
import { GreenLeaves, LogoDisc } from '../GreenDecor'
import { useLanguage } from '../../hooks/useLanguage'
import { hasLaunched, onLaunched } from '../../lib/sessionMoments'
import { AuthLink } from './AuthLink'
import { useAuthView } from '../../lib/authView'
import { CompactFieldsContext } from '../../lib/fieldSize'

interface AuthShellProps {
  /** The card's title and the line under it, in the green header. */
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  /** Extra classes for the card body (e.g. `text-center`). */
  cardClassName?: string
  /** "← Sign in" at the top of the header: a page to go to, or an action. */
  back?: { label: string; to?: string; onClick?: () => void }
  /** The pig logo in the header (Sign in, Create account). */
  showLogo?: boolean
  /** Without the logo: an icon in the header's circle (Account rules' shield). */
  icon?: ReactNode
  /** Features · Roles · How to use under the card. */
  showAboutNav?: boolean
  /** A wider card (Create account's two columns). */
  wide?: boolean
}

// The background photo and card come in once per visit; moving between
// Sign in / Create account / Reset slides the cards (AuthStage).
let shellShown = false

const backClass =
  'relative -ml-1.5 inline-flex items-center gap-[3px] rounded-lg py-0.5 pl-0.5 pr-1.5 text-[12px] leading-[18px] font-semibold text-white transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70'

// Shared shell for every auth screen (Login, Sign Up, Forgot/Reset Password,
// Account rules): the pig-farm photo (`/pigBG.jpg`) as a fixed full-viewport
// background with the soft Sow2Track green tint, the language switch, and one
// white card — a curved green header (soft light, faint leaves, the logo,
// title), the screen's form, then Features · Roles · How to use, which open
// "About Sow2Track". Same look as the phone's login screens.
export function AuthShell({
  title,
  subtitle,
  children,
  cardClassName = '',
  back,
  showLogo = true,
  icon,
  showAboutNav = true,
  wide = false,
}: AuthShellProps) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const [aboutTab, setAboutTab] = useState<AboutTab | null>(null)
  const [firstShow] = useState(() => !shellShown)
  // Moving to another login screen: this card slides (in, or out on top).
  const { slide, leaving } = useAuthView()
  useEffect(() => {
    shellShown = true
  }, [])
  // On opening, the card waits under the green, then rises as it lifts.
  const [revealed, setRevealed] = useState(hasLaunched)
  useEffect(() => onLaunched(() => setRevealed(true)), [])
  // Language switches fade the card's words (not on first show).
  const [firstLanguage] = useState(language)
  const languageChanged = language !== firstLanguage

  return (
    <div className="relative min-h-screen overflow-x-clip">
      {/* The photo stays still while cards slide (the leaving screen has none). */}
      {!leaving && (
        <>
          <div
            className={`fixed -inset-2 -z-10 bg-cover blur-[2px] brightness-95 ${firstShow ? 'auth-bg-in' : ''}`}
            style={{ backgroundImage: "url('/pigBG.jpg')", backgroundPosition: 'center 65%' }}
          />
          <div className="fixed inset-0 -z-10 bg-emerald-700/20" />
        </>
      )}

      <div className="absolute right-[18px] top-[14px] z-10">
        <LanguageToggle />
      </div>
      <div className="flex min-h-screen flex-col items-center justify-center px-3 py-[30px] sm:px-4">
        <div
          className={`w-full ${wide ? 'max-w-[440px]' : 'max-w-[380px]'} overflow-hidden rounded-[22px] bg-white shadow-[0_0_0_1px_rgba(4,30,22,0.04),0_2px_4px_rgba(4,30,22,0.06),0_32px_64px_-24px_rgba(4,30,22,0.55)] ${slide || (firstShow ? (revealed ? 'mo-card-rise' : 'mo-card-wait') : '')}`}
        >
          <div key={language} className={languageChanged ? 'auth-lang-in' : ''}>
            {/* The green header, with a curved bottom edge. */}
            <div className="relative overflow-hidden rounded-b-[50%_22px] bg-[radial-gradient(130%_90%_at_50%_20%,#12a87d_0%,#047857_50%,#053d2f_100%)] px-[22px] pb-7 pt-[22px] text-center text-white">
              <GreenLeaves variant="header" />
              {back && (
                <div className="relative -mt-1 mb-0.5 flex min-h-[18px]">
                  {back.to ? (
                    <AuthLink to={back.to} className={backClass}>
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      {back.label}
                    </AuthLink>
                  ) : (
                    <button type="button" onClick={back.onClick} className={backClass}>
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      {back.label}
                    </button>
                  )}
                </div>
              )}
              {showLogo && <LogoDisc className={`relative mx-auto ${back ? 'mb-1.5 size-[44px]' : 'mb-2 size-[54px]'}`} />}
              {!showLogo && icon && (
                <span className="relative mx-auto mb-1.5 grid size-[44px] place-items-center rounded-full border-[1.5px] border-white/35 bg-white/15 [&>svg]:size-5">
                  {icon}
                </span>
              )}
              <h1 className={`relative whitespace-nowrap font-bold leading-tight tracking-tight ${showLogo && !back ? 'text-[20px]' : 'text-[18px]'}`}>{title}</h1>
              {subtitle && <p className="relative mt-1 text-[12.5px] leading-snug text-white/85">{subtitle}</p>}
            </div>

            <CompactFieldsContext.Provider value={true}>
              <div className={`px-5 pb-[18px] pt-0.5 sm:px-[26px] ${cardClassName}`}>{children}</div>
            </CompactFieldsContext.Provider>
          </div>

          {/* Features · Roles · How to use */}
          {showAboutNav ? (
            <nav
              aria-label={t('aboutAppTitle')}
              className="flex flex-nowrap justify-center gap-1 border-t border-neutral-100 bg-neutral-50 p-2"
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
                  className="inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-[12px] font-medium text-neutral-700 transition-colors duration-150 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
                >
                  <Icon className="size-3.5 text-emerald-600" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
          ) : (
            null
          )}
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
