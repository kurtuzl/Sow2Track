import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { ApiError } from '../../lib/api/client'
import { caretakerApi } from '../../lib/api/caretakers'
import { useLanguage } from '../../hooks/useLanguage'
import type { Caretaker } from '../../lib/types'

interface Props {
  onClose: () => void
  onInvited: (caretaker: Caretaker) => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Owner-side invite: single email field -> POST /api/caretakers. Always
// creates a "pending" record — there is no real email service and no
// Caretaker-side accept flow yet (deferred phase), so the invite always just
// shows up as pending in the Owner UI.
export function InviteCaretakerModal({ onClose, onInvited }: Props) {
  const { t } = useLanguage()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = email.trim()
    if (!trimmed) {
      setError(t('caretakerEmailRequired'))
      return
    }
    if (!EMAIL_RE.test(trimmed)) {
      setError(t('invalidCaretakerEmail'))
      return
    }
    setError('')
    setSubmitting(true)
    try {
      const caretaker = await caretakerApi.invite(trimmed)
      toast.success(t('invitationSentMessage', { email: caretaker.email }))
      onInvited(caretaker)
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(err.reason === 'active-elsewhere' ? t('caretakerActiveElsewhere') : t('duplicateCaretakerInvite'))
      } else {
        toast.error(err instanceof Error ? err.message : t('couldNotSendInvitation'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('inviteCaretaker')}>
      <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
        <TextField
          label={
            <>
              {t('caretakerEmailLabel')} <span className="text-red-500">*</span>
            </>
          }
          type="email"
          required
          error={error}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError('')
          }}
          placeholder={t('caretakerEmailPlaceholder')}
        />

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          {t('sendInvitation')}
        </Button>
      </form>
    </Modal>
  )
}
