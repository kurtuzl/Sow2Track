import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { DeleteWithCodeModal } from '../ui/DeleteWithCodeModal'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { getDeletePreview, type DeletePreviewFarm } from '../../lib/api/users'
import { isWrongCurrentPassword } from '../../lib/authErrors'
import { ApiError } from '../../lib/api/client'

type Preview = { role: 'Owner' | 'Caretaker'; farms: DeletePreviewFarm[] }

/**
 * Settings → Delete account: first what will be lost (real counts) with
 * Cancel / Proceed, then the typed code + password. Same flow as the phone.
 */
export function DeleteAccountModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage()
  const { user, deleteAccount } = useAuth()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<Preview | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [step, setStep] = useState<'warn' | 'code'>('warn')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getDeletePreview()
      .then((res) => alive && setPreview({ role: res.role, farms: res.farms }))
      .catch(() => alive && setLoadError(true))
    return () => {
      alive = false
    }
  }, [])

  async function handleDelete(password: string) {
    setBusy(true)
    setError(null)
    try {
      await deleteAccount(password)
      toast.success(t('daDone'))
      navigate('/login', { replace: true })
    } catch (err) {
      if (isWrongCurrentPassword(err)) setError(t('currentPasswordWrong'))
      else if (err instanceof ApiError && err.status === 401) setError(t('daAgain'))
      else setError(t('daFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'code') {
    return (
      <DeleteWithCodeModal
        title={t('daCodeTitle')}
        hint={t('daCodeHint')}
        passwordLabel={t('daPasswordLabel')}
        confirmLabel={t('daCodeTitle')}
        error={error}
        busy={busy}
        onConfirm={(password) => void handleDelete(password)}
        onClose={onClose}
      />
    )
  }

  const email = user?.email ?? ''
  const owner = preview?.role === 'Owner'
  const caretakers = owner ? preview.farms.reduce((sum, f) => sum + (f.caretakers ?? 0), 0) : 0

  return (
    <Modal open onClose={onClose} title={t('daTitle')}>
      <div className="space-y-4 p-6" data-testid="delete-account-warning">
        <div className="flex items-start gap-3">
          <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
            <UserX className="size-5 text-red-600" aria-hidden="true" />
          </span>
          <div className="min-w-0 text-sm text-neutral-700">
            {!preview && !loadError && <p>{t('daLoading')}</p>}
            {loadError && <p className="text-red-700">{t('daLoadFailed')}</p>}
            {preview && owner && (
              <>
                <p className="font-semibold text-neutral-900">{t('daOwnerIntro')}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {preview.farms.map((f) => (
                    <li key={f.id}>
                      {t('daFarmLine', {
                        farm: f.name,
                        sows: f.sows ?? 0,
                        boars: f.boars ?? 0,
                        breedings: f.breedings ?? 0,
                        checks: f.healthChecks ?? 0,
                        tasks: f.tasks ?? 0,
                      })}
                    </li>
                  ))}
                  <li>{t('daOwnerLogin', { email })}</li>
                </ul>
                {caretakers > 0 && <p className="mt-2">{t('daOwnerCaretakers', { n: caretakers })}</p>}
              </>
            )}
            {preview && !owner && (
              <>
                <p className="font-semibold text-neutral-900">{t('daCaretakerIntro')}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {preview.farms.map((f) => (
                    <li key={f.id}>
                      {t('daCaretakerLeave', { farm: f.farmName ?? '' })}{' '}
                      {(f.openTasks ?? 0) + (f.farrowings ?? 0) > 0 &&
                        t('daCaretakerWork', { tasks: f.openTasks ?? 0, farrowings: f.farrowings ?? 0 })}
                    </li>
                  ))}
                  <li>{t('daCaretakerKeep')}</li>
                  <li>{t('daCaretakerLogin', { email })}</li>
                </ul>
              </>
            )}
          </div>
        </div>

        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 flex-shrink-0" aria-hidden="true" />
          {t('daCannotUndo')}
        </p>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-neutral-300 py-3 font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            data-testid="delete-account-proceed"
            disabled={!preview}
            onClick={() => setStep('code')}
            className="flex-1 rounded-xl bg-red-600 py-3 font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('daProceed')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
