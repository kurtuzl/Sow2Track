import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useLanguage } from '../hooks/useLanguage'
import { firstName, setGoodbyeHandler } from '../lib/goodbye'
import { LogoDisc } from './GreenDecor'
import { markLaunched, setWelcomeHandler } from '../lib/sessionMoments'

/** When the opening's green lifts away (ms) — the mockup's timing. */
const LAUNCH_MS = 2000
/** How long the logging-out green takes to cover the page (.mo-spread). */
const SPREAD_MS = 750

const LEAF = 'M10 90 C 10 40, 45 8, 92 8 C 92 55, 60 92, 10 90 Z'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

type Fly = { left: number; top: number; size: number; landed: boolean; gone: boolean }

/** The logo flies from [disc] into the sidebar's logo (if it's showing). */
function flyLogo(disc: DOMRect, setFly: (update: Fly | null | ((f: Fly | null) => Fly | null)) => void): boolean {
  const target = document.querySelector<HTMLElement>('[data-header-logo]')
  if (!target) return false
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
  }, 700)
  setTimeout(() => setFly(null), 950)
  return true
}

/**
 * One green moment, exactly as in the mockup: the brand green with soft
 * light drifting and three faint leaves swaying, the curved edge it lifts
 * away with, and in the middle the logo circle, a big title and a line.
 * contained: inside its parent (the demo window) instead of the whole screen.
 */
export function Moment({
  go,
  open = false,
  className = '',
  style,
  discRef,
  hideDisc = false,
  title,
  tag,
  bar = false,
  contained = false,
}: {
  go: boolean
  open?: boolean
  className?: string
  style?: CSSProperties
  discRef?: Ref<HTMLSpanElement>
  hideDisc?: boolean
  title: ReactNode
  tag?: ReactNode
  bar?: boolean
  contained?: boolean
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`mo-green mo-on ${contained ? 'absolute' : 'fixed'} inset-0 z-[100] text-white ${go ? 'mo-go' : ''} ${open ? 'mo-open' : ''} ${className}`}
      style={style}
    >
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <i className="mo-dg mo-d1" />
        <i className="mo-dg mo-d2" />
        {['mo-f1', 'mo-f2', 'mo-f3'].map((place) => (
          <svg key={place} viewBox="0 0 100 100" className={`mo-lf ${place}`}>
            <path d={LEAF} />
          </svg>
        ))}
      </div>
      <div aria-hidden="true" className="mo-lip" />
      <div className="mo-center">
        <span ref={discRef} className={`mo-disc ${hideDisc ? 'invisible' : ''}`}>
          <img src="/pig_nobg.png" alt="" draggable={false} />
        </span>
        <b className="mo-name">{title}</b>
        {tag && <span className="mo-tag">{tag}</span>}
      </div>
      {bar && (
        <div aria-hidden="true" className="mo-bar">
          <i />
        </div>
      )}
    </div>
  )
}

/**
 * The opening, "Welcome back" and logging-out screens, above every page —
 * the mockup's Web window.
 *
 * Opening: the green fades in; the logo circle grows in, the logo pops and
 * breathes while soft rings ripple out, "Sow2Track" comes into focus, the
 * tagline fades in, a slim bar fills. At 2 s — not logged in: the green lifts
 * away with its curved edge as the login card rises; logged in: "Welcome
 * back, Juan!", then the green fades and the logo flies into the sidebar.
 * Signing in: "Welcome back, Juan!" on the green (the logo pops, breathes and
 * ripples like the opening), then the same flight.
 * Logging out: the green spreads from the click with "You're logged out"
 * (the same moving logo),
 * then lifts to Sign in.
 */
export function SessionTransitions() {
  const { user, initializing } = useAuth()
  const { t } = useLanguage()
  const [launch, setLaunch] = useState<'playing' | 'leaving' | 'done'>('playing')
  const [launchGo, setLaunchGo] = useState(false)
  const [introDone, setIntroDone] = useState(false)
  const [fly, setFly] = useState<Fly | null>(null)
  const [welcome, setWelcome] = useState<{ name: string; go: boolean; leaving: boolean } | null>(null)
  const welcomeDiscRef = useRef<HTMLSpanElement>(null)
  const [bye, setBye] = useState<{ name: string; go: boolean; leaving: boolean; x: string; y: string } | null>(null)
  const discRef = useRef<HTMLSpanElement>(null)

  // The opening has played and we know who's here.
  const ready = introDone && !initializing
  // Logged in: "Welcome back, Juan!" for a moment before leaving.
  const greeting = ready && !!user
  const greetName = firstName(user?.displayName)

  useEffect(() => {
    // The page's own green (index.html) until this opening is up.
    document.documentElement.style.removeProperty('background')
    const go = setTimeout(() => setLaunchGo(true), 60)
    const timer = setTimeout(() => setIntroDone(true), LAUNCH_MS)
    return () => {
      clearTimeout(go)
      clearTimeout(timer)
    }
  }, [])

  // One step per timer, so a re-render never cancels the next one.
  useEffect(() => {
    if (!ready || launch !== 'playing') return
    const timer = setTimeout(() => {
      // Logged in: the logo flies to the sidebar's logo (if it's showing).
      const disc = discRef.current?.getBoundingClientRect()
      if (user && disc) flyLogo(disc, setFly)
      setLaunch('leaving')
      // Not logged in: the login card rises as the green lifts.
      markLaunched()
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
      setBye({ name, go: false, leaving: false, x, y })
      await nextFrame()
      setBye({ name, go: true, leaving: false, x, y })
      // Log out only once the green covers the page (its spread is .7 s) —
      // never Sign in showing first. It lifts at 2.2 s.
      await wait(SPREAD_MS)
      try {
        await Promise.all([run(), wait(2200 - SPREAD_MS)])
      } catch (error) {
        setBye(null)
        throw error
      }
      setBye({ name, go: true, leaving: true, x, y })
      await wait(900)
      setBye(null)
    })
    return () => setGoodbyeHandler(null)
  }, [])

  useEffect(() => {
    setWelcomeHandler(async ({ name, run }) => {
      setWelcome({ name, go: false, leaving: false })
      await nextFrame()
      setWelcome({ name, go: true, leaving: false })
      await wait(1500)
      run()
      // Let the Dashboard and its sidebar logo appear under the green.
      await nextFrame()
      const disc = welcomeDiscRef.current?.getBoundingClientRect()
      if (disc) flyLogo(disc, setFly)
      setWelcome({ name, go: true, leaving: true })
      await wait(950)
      setWelcome(null)
    })
    return () => setWelcomeHandler(null)
  }, [])

  return (
    <>
      {launch !== 'done' && (
        <Moment
          open
          go={launchGo}
          bar
          // Up at once (no fade-in): the page loading underneath never shows.
          className={`mo-instant ${launch === 'leaving' ? (user ? 'mo-fade' : 'mo-lift') : ''}`}
          discRef={discRef}
          hideDisc={!!fly}
          title="Sow2Track"
          tag={greeting ? (greetName ? t('welcomeBackName', { name: greetName }) : t('welcomeBack')) : t('aboutSubtitle')}
        />
      )}

      {welcome && (
        <Moment
          open
          go={welcome.go}
          className={welcome.leaving ? 'mo-fade' : ''}
          discRef={welcomeDiscRef}
          hideDisc={!!fly}
          title={welcome.name ? t('welcomeBackName', { name: welcome.name }) : t('welcomeBack')}
        />
      )}

      {fly && (
        <LogoDisc
          className={`launch-flyer pointer-events-none fixed z-[101] ${fly.landed ? '!border-transparent !bg-transparent !shadow-none' : ''} ${fly.gone ? 'opacity-0' : ''}`}
          style={{ left: fly.left, top: fly.top, width: fly.size, height: fly.size }}
        />
      )}

      {bye && (
        <Moment
          open
          go={bye.go}
          className={`mo-spread ${bye.leaving ? 'mo-lift' : ''}`}
          style={{ '--x': bye.x, '--y': bye.y } as CSSProperties}
          title={t('loggedOutTitle')}
          tag={bye.name ? t('seeYouNextTimeName', { name: bye.name }) : t('seeYouNextTime')}
        />
      )}
    </>
  )
}
