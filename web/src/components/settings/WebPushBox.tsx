import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Bell, BellOff, Check } from 'lucide-react'
import { useLanguage } from '../../hooks/useLanguage'
import {
  isBrave,
  showTestPopUp,
  turnOffWebPush,
  turnOnWebPush,
  webPushState,
  type WebPushState,
} from '../../lib/webPush'

/** Notification Settings: "Pop-ups on this computer" — turn on (the browser
 *  asks once), on (Send a test / Turn off here), blocked (where to allow it;
 *  Brave's own setting). Which ones pop up are the switches below. */
export function WebPushBox() {
  const { t } = useLanguage()
  const [state, setState] = useState<WebPushState | null>(null)
  const [asking, setAsking] = useState(false)
  const [brave, setBrave] = useState(false)

  useEffect(() => {
    let alive = true
    void webPushState().then((s) => alive && setState(s))
    void isBrave().then((b) => alive && setBrave(b))
    return () => {
      alive = false
    }
  }, [])

  async function turnOn() {
    setAsking(true)
    try {
      const next = await turnOnWebPush()
      setState(next)
      if (next === 'on') {
        toast.success(t('wpTurnedOn'))
        await showTestPopUp(t('wpTestTitle'), t('wpTestBody')).catch(() => {})
      }
    } catch {
      toast.error(t('wpFailed'))
    } finally {
      setAsking(false)
    }
  }

  async function turnOff() {
    await turnOffWebPush()
    setState('off')
    toast.success(t('wpTurnedOff'))
  }

  // Not known yet, or this browser / site can't: one quiet line.
  if (state === null) return null
  if (state === 'unsupported' || state === 'notReady') {
    return (
      <p data-testid="web-push-box" data-state={state} className="mb-4 flex items-start gap-2 rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-500">
        <BellOff className="mt-px size-3.5 flex-shrink-0" aria-hidden="true" />
        {t(state === 'unsupported' ? 'wpUnsupported' : 'wpNotReady')}
      </p>
    )
  }

  const blocked = state === 'blocked' || state === 'pushServiceOff'
  return (
    <div className="mb-4">
      <div
        data-testid="web-push-box"
        data-state={state}
        className={`rounded-xl border p-3.5 ${blocked ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50/40'}`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`flex size-8 flex-shrink-0 items-center justify-center rounded-[9px] ${
              state === 'on' ? 'bg-emerald-600 text-white' : blocked ? 'bg-amber-100 text-amber-700' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {state === 'on' ? (
              <Check className="size-4" aria-hidden="true" />
            ) : blocked ? (
              <BellOff className="size-[17px]" aria-hidden="true" />
            ) : (
              <Bell className="size-[17px]" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            {blocked ? (
              <>
                <div className="font-semibold text-amber-900">{t('wpBlockedTitle')}</div>
                <p className="mt-1 rounded-lg bg-white/70 px-3 py-2 text-sm text-neutral-700">
                  {t(state === 'pushServiceOff' || brave ? 'wpBraveOff' : 'wpBlockedSite')}
                </p>
                <button
                  type="button"
                  data-testid="web-push-try-again"
                  disabled={asking}
                  onClick={() => void turnOn()}
                  className="mt-2.5 rounded-xl border-2 border-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-60"
                >
                  {t('wpTryAgain')}
                </button>
              </>
            ) : state === 'on' ? (
              <>
                <div className="font-semibold text-neutral-900">
                  {t('wpTitle')}{' '}
                  <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                    {t('wpOnBadge')}
                  </span>
                </div>
                <div className="mt-0.5 text-sm text-neutral-600">{t('wpOnDesc')}</div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="web-push-test"
                    onClick={() => void showTestPopUp(t('wpTestTitle'), t('wpTestBody')).catch(() => toast.error(t('wpFailed')))}
                    className="rounded-xl border-2 border-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
                  >
                    {t('wpTest')}
                  </button>
                  <button
                    type="button"
                    data-testid="web-push-off"
                    onClick={() => void turnOff()}
                    className="rounded-xl px-3 py-1.5 text-sm font-medium text-neutral-500 transition-colors hover:bg-neutral-100"
                  >
                    {t('wpTurnOff')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="font-semibold text-neutral-900">{t('wpTitle')}</div>
                {asking ? (
                  <p className="mt-1 flex items-center gap-2 text-sm text-neutral-600">
                    <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-emerald-500 border-r-transparent" />
                    {t('wpAsking')}
                  </p>
                ) : (
                  <>
                    <div className="mt-0.5 text-sm text-neutral-600">{t('wpOffDesc')}</div>
                    <button
                      type="button"
                      data-testid="web-push-on"
                      onClick={() => void turnOn()}
                      className="mt-2.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      {t('wpTurnOn')}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-neutral-500">{t('wpWhich')}</p>
    </div>
  )
}
