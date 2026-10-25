import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useLanguage } from '../hooks/useLanguage'
import { firstName, setGoodbyeHandler } from '../lib/goodbye'
import { MADE_BY } from '../lib/support'

/** How long the opening plays before the app shows (ms). */
const LAUNCH_MS = 2200

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const LEAF = 'M10 90 C 10 40, 45 8, 92 8 C 92 55, 60 92, 10 90 Z'

/** The pig logo on a soft see-through circle with a thin white edge. */
function LogoDisc({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return (
    <span
      className={`grid place-items-center rounded-full border-[1.5px] border-white/35 bg-white/15 shadow-[0_16px_36px_-16px_rgba(0,0,0,0.3)] ${className}`}
      style={style}
    >
      <img src="/pig_nobg.png" alt="" className="size-[80%]" draggable={false} />
    </span>
  )
}

/**
 * The brand green: soft light drifting, faint leaves swaying at the edges,
 * and the curved edge it lifts away with (just below the screen).
 */
function Green({ className = '', style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[100] text-white ${className}`}
      style={style}
    >
      <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(120%_75%_at_50%_36%,#12a87d_0%,#047857_46%,#053d2f_100%)]">
        <div aria-hidden="true" className="launch-drift-a absolute -left-[20%] -top-[15%] aspect-square w-[70%] rounded-full bg-[radial-gradient(circle,rgba(110,231,183,0.4),transparent_70%)] blur-3xl" />
        <div aria-hidden="true" className="launch-drift-b absolute -bottom-[10%] -right-[18%] aspect-square w-[60%] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.35),transparent_70%)] blur-3xl" />
        {[
          'left-[-6%] bottom-[4%] w-[24%] -rotate-[18deg]',
          'right-[-6%] top-[6%] w-[24%] rotate-[160deg]',
          'right-[6%] bottom-[-8%] w-[14%] -rotate-[60deg]',
        ].map((place) => (
          <svg key={place} aria-hidden="true" viewBox="0 0 100 100" className={`absolute opacity-[0.07] ${place}`}>
            <path d={LEAF} fill="white" className="launch-sway origin-[20%_90%]" />
          </svg>
        ))}
      </div>
      {/* The curtain's curved bottom edge. */}
      <div aria-hidden="true" className="absolute -left-[10%] -right-[10%] top-full h-[14vh] -translate-y-1/2 rounded-b-[50%] bg-[#053d2f]" />
      {children}
    </div>
  )
}

/**
 * The opening and logging-out screens, above every page — the same as the
 * phone's.
 *
 * Opening: the pig logo grows in on a see-through circle with two soft
 * rings, "Sow2Track" comes into focus, the tagline rises, a slim bar fills
 * with a shine. Then — not logged in: the green lifts away with a curved
 * edge to Login; logged in: "Welcome back, Juan!", then the green fades and
 * the logo flies up into the sidebar's logo.
 */
export function SessionTransitions() {
  const { user, initializing } = useAuth()
  const { t } = useLanguage()
  const [launch, setLaunch] = useState<'playing' | 'leaving' | 'done'>('playing')
  const [introDone, setIntroDone] = useState(false)
  const [fly, setFly] = useState<{ left: number; top: number; size: number; landed: boolean; gone: boolean } | null>(null)
  const [bye, setBye] = useState<{ name: string; state: 'working' | 'done' | 'leaving'; x: string; y: string } | null>(
    null,
  )
  const discRef = useRef<HTMLSpanElement>(null)

  // The opening has played and we know who's here.
  const ready = introDone && !initializing
  // Logged in: "Welcome back, Juan!" for a moment before leaving.
  const greeting = ready && !!user
  const greetName = firstName(user?.displayName)

  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), LAUNCH_MS)
    return () => clearTimeout(timer)
  }, [])

  // One step per timer, so a re-render never cancels the next one.
  useEffect(() => {
    if (!ready || launch !== 'playing') return
    const timer = setTimeout(() => {
      // Logged in: the logo flies to the sidebar's logo (if it's showing).
      const target = user ? document.querySelector<HTMLElement>('[data-header-logo]') : null
      const disc = discRef.current?.getBoundingClientRect()
      if (target && disc) {
        const to = target.getBoundingClientRect()
        const size = to.width / 0.8 // the logo is 80% of its circle
        target.style.visibility = 'hidden'
        setFly({ left: disc.left, top: disc.top, size: disc.width, landed: false, gone: false })
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            setFly({ left: to.left - (size - to.width) / 2, top: to.top - (size - to.height) / 2, size, landed: true, gone: false }),
          ),
        )
        // Crossfade into the sidebar's own logo as it lands.
        setTimeout(() => {
          target.style.visibility = ''
          setFly((f) => (f ? { ...f, gone: true } : f))
        }, 650)
        setTimeout(() => setFly(null), 900)
      }
      setLaunch('leaving')
    }, user ? 1100 : 0)
    return () => clearTimeout(timer)
  }, [ready, launch, user])

  useEffect(() => {
    if (launch !== 'leaving') return
    const timer = setTimeout(() => setLaunch('done'), 900)
    return () => clearTimeout(timer)
  }, [launch])

  useEffect(() => {
    setGoodbyeHandler(async ({ name, run, from }) => {
      const x = from ? `${(from.x / window.innerWidth) * 100}%` : '50%'
      const y = from ? `${(from.y / window.innerHeight) * 100}%` : '50%'
      setBye({ name, state: 'working', x, y })
      try {
        await Promise.all([run(), wait(1500)])
      } catch (error) {
        setBye(null)
        throw error
      }
      setBye({ name, state: 'done', x, y })
      await wait(1400)
      setBye({ name, state: 'leaving', x, y })
      await wait(900)
      setBye(null)
    })
    return () => setGoodbyeHandler(null)
  }, [])

  const leaveClass = launch === 'leaving' ? (user ? 'launch-fade' : 'launch-lift') : ''

  return (
    <>
      {launch !== 'done' && (
        <Green className={leaveClass}>
          <div className="absolute inset-0 flex flex-col items-center justify-center pb-[4vh]">
            <div className="relative size-32 sm:size-36">
              <span aria-hidden="true" className="launch-halo absolute inset-0 rounded-full border-[1.5px] border-white/45" />
              <span aria-hidden="true" className="launch-halo-2 absolute inset-0 rounded-full border-[1.5px] border-white/45" />
              <span ref={discRef} className={`launch-pop absolute inset-0 ${fly ? 'invisible' : ''}`}>
                <LogoDisc className="size-full" />
              </span>
            </div>
            <h1 className="launch-focus mt-5 text-3xl font-extrabold tracking-tight">Sow2Track</h1>
            <p className="launch-rise relative mt-1 h-5 text-sm [animation-delay:0.4s]">
              {greeting ? (
                <span key="greet" className="launch-rise block font-semibold">
                  {greetName ? t('welcomeBackName', { name: greetName }) : t('welcomeBack')}
                </span>
              ) : (
                <span key="tag" className="block text-white/80">
                  {t('aboutSubtitle')}
                </span>
              )}
            </p>
          </div>
          <div
            className={`launch-rise absolute inset-x-0 bottom-10 flex flex-col items-center gap-4 transition-opacity duration-300 [animation-delay:0.5s] ${greeting ? 'opacity-0' : ''}`}
          >
            <div className="h-[3px] w-40 overflow-hidden rounded-full bg-white/20">
              <div className="launch-bar relative h-full overflow-hidden rounded-full bg-white">
                <span className="launch-shine absolute inset-y-0 w-2/5 bg-gradient-to-r from-transparent via-emerald-500/55 to-transparent" />
              </div>
            </div>
            <p className="text-xs tracking-wide text-white/70">
              {t('launchBy')} <span className="font-semibold text-white/90">{MADE_BY}</span>
            </p>
          </div>
          <span className="sr-only">Loading</span>
        </Green>
      )}

      {fly && (
        <LogoDisc
          className={`launch-flyer pointer-events-none fixed z-[101] ${fly.landed ? '!border-transparent !bg-transparent !shadow-none' : ''} ${fly.gone ? 'opacity-0' : ''}`}
          style={{ left: fly.left, top: fly.top, width: fly.size, height: fly.size }}
        />
      )}

      {bye && (
        <Green
          className={`bye-spread ${bye.state === 'leaving' ? 'launch-lift' : ''}`}
          style={{ '--x': bye.x, '--y': bye.y } as CSSProperties}
        >
          <div className="launch-rise absolute inset-0 flex flex-col items-center justify-center [animation-delay:0.35s]">
            <div className="relative grid size-28 place-items-center">
              <svg viewBox="0 0 70 70" className="absolute inset-0" aria-hidden="true">
                <circle cx="35" cy="35" r="32" fill="none" strokeWidth="3" className="stroke-white/20" />
                <circle
                  cx="35"
                  cy="35"
                  r="32"
                  fill="none"
                  strokeWidth="3"
                  strokeLinecap="round"
                  className={`stroke-white transition-[stroke-dasharray] duration-500 ${bye.state === 'working' ? 'bye-spin' : ''}`}
                  strokeDasharray={bye.state === 'working' ? '60 202' : '202 0'}
                />
              </svg>
              {bye.state === 'working' ? (
                <LogoDisc className="size-[72%]" />
              ) : (
                <span className="auth-pop-in grid size-[72%] place-items-center rounded-full bg-white shadow-[0_10px_24px_-10px_rgba(0,0,0,0.4)]">
                  <svg viewBox="0 0 24 24" className="size-[52%]" aria-hidden="true">
                    <path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      fill="none"
                      stroke="#047857"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="bye-draw"
                    />
                  </svg>
                </span>
              )}
            </div>
            <div key={bye.state === 'working' ? 'working' : 'done'} className="auth-tab-in mt-6 text-center">
              <p className="text-xl font-bold">{bye.state === 'working' ? t('loggingOut') : t('loggedOutTitle')}</p>
              <p className="mt-1 text-sm text-white/80">
                {bye.state === 'working'
                  ? t('loggingOutSub')
                  : bye.name
                    ? t('seeYouNextTimeName', { name: bye.name })
                    : t('seeYouNextTime')}
              </p>
            </div>
          </div>
        </Green>
      )}
    </>
  )
}
