import { useEffect, useState, type FormEvent } from 'react'
import { FirebaseError } from 'firebase/app'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { getMyProfile, updateMyProfile } from '../../lib/api/users'
import { ApiError } from '../../lib/api/client'
import { friendlyAuthError, isWrongCurrentPassword } from '../../lib/authErrors'
import { StillNeeded } from '../ui/FormNotes'
import { useFormCheck } from '../../hooks/useFormCheck'
import { EmailVerificationStatus, EmailVerifiedTag } from '../layout/VerifyEmailBanner'

interface AccountSettingsModalProps {
  onClose: () => void
}

// Figma Make `AccountSettingsModal`, scoped to Phase 1: Name (editable) +
// Email (editable, via Firebase's verification-link flow). Change Password
// is its own top-level Settings row/modal (`ChangePasswordModal`), and Farm
// Name/Phone are excluded — Farm Management already owns the former, and the
// latter isn't part of the current profile schema.
export function AccountSettingsModal({ onClose }: AccountSettingsModalProps) {
  const { user, updateDisplayName, updateEmail } = useAuth()
  const { t } = useLanguage()

  const originalEmail = user?.email ?? ''
  const [name, setName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(originalEmail)
  const [emailPassword, setEmailPassword] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)

  const emailChanged = email.trim().toLowerCase() !== originalEmail.toLowerCase()

  // Contact (optional): phone, and the Owner's recovery email.
  const [savedPhone, setSavedPhone] = useState('')
  const [savedRecovery, setSavedRecovery] = useState('')
  const [phone, setPhone] = useState('')
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  useEffect(() => {
    let alive = true
    getMyProfile()
      .then(({ user: me }) => {
        if (!alive) return
        setSavedPhone(me.phone ?? '')
        setPhone(me.phone ?? '')
        setSavedRecovery(me.recoveryEmail ?? '')
        setRecoveryEmail(me.recoveryEmail ?? '')
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  const phoneChanged = phone.trim() !== savedPhone
  const recoveryChanged = recoveryEmail.trim().toLowerCase() !== savedRecovery.toLowerCase()

  // What needs fixing — red on its field once Save is pressed.
  const check = useFormCheck()
  const problems = {
    name: !name.trim() && t('nameRequired'),
    password: emailChanged && !emailPassword && t('enterPasswordForEmailChange'),
  }

  async function handleSaveAccount(event: FormEvent) {
    event.preventDefault()
    if (!check.passes(Object.values(problems))) return
    const trimmedName = name.trim()

    setSavingAccount(true)
    try {
      if (trimmedName !== (user?.displayName ?? '')) {
        await updateDisplayName(trimmedName)
      }
      if (phoneChanged || recoveryChanged) {
        try {
          await updateMyProfile({
            ...(phoneChanged ? { phone: phone.trim() } : {}),
            ...(recoveryChanged ? { recoveryEmail: recoveryEmail.trim() } : {}),
          })
        } catch (error) {
          // Someone else's login can't be the recovery email: say so on the field.
          if (error instanceof ApiError && error.reason === 'RECOVERY_IS_CARETAKER') {
            setRecoveryError(t('recoveryIsCaretaker'))
            return
          }
          if (error instanceof ApiError && error.reason === 'RECOVERY_IS_ANOTHER_LOGIN') {
            setRecoveryError(t('recoveryIsAnotherLogin'))
            return
          }
          if (error instanceof ApiError && error.reason === 'PHONE_IN_USE') {
            setPhoneError(t('phoneInUse'))
            return
          }
          throw error
        }
        setSavedPhone(phone.trim())
        setSavedRecovery(recoveryEmail.trim())
      }
      if (emailChanged) {
        await updateEmail(emailPassword, email)
        toast.success(t('verificationLinkSentMessage'))
        setEmail(originalEmail)
        setEmailPassword('')
      } else {
        toast.success(t('accountSettingsUpdated'))
      }
      onClose()
    } catch (error) {
      toast.error(
        isWrongCurrentPassword(error)
          ? t('currentPasswordWrong')
          : error instanceof FirebaseError
            ? friendlyAuthError(error, t)
            : error instanceof Error
              ? error.message
              : t('couldNotUpdateAccount'),
      )
    } finally {
      setSavingAccount(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('accountSettingsTitle')}>
      <form onSubmit={handleSaveAccount} className="space-y-4 p-6" noValidate>
        <TextField
          label={t('fullNameLabel')}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={check.show(problems.name)}
        />

        <TextField
          label={
            <>
              {t('emailLabel')}
              <EmailVerifiedTag />
            </>
          }
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={emailChanged ? t('verificationLinkHint') : undefined}
        />
        {/* Verified? (the top bar's buttons, always here) */}
        {!emailChanged && <EmailVerificationStatus />}

        <TextField
          label={t('phoneOptionalLabel')}
          type="tel"
          name="phone"
          autoComplete="tel"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value)
            setPhoneError('')
          }}
          placeholder="0917 123 4567"
          hint={t('phoneOwnerHint')}
          error={phoneError || undefined}
        />

        <TextField
          label={t('recoveryEmailLabel')}
          type="email"
          name="recoveryEmail"
          value={recoveryEmail}
          onChange={(e) => {
            setRecoveryEmail(e.target.value)
            setRecoveryError('')
          }}
          placeholder="backup@example.com"
          hint={t('recoveryEmailHint')}
          error={recoveryError || undefined}
        />

        {emailChanged && (
          <TextField
            label={t('currentPasswordLabel')}
            type="password"
            autoComplete="current-password"
            required
            value={emailPassword}
            onChange={(e) => setEmailPassword(e.target.value)}
            hint={t('requiredToConfirmEmailChange')}
            error={check.show(problems.password)}
          />
        )}

        <ModalFooter>
          <StillNeeded
            items={[
              ...(name.trim() ? [] : [t('fullNameLabel')]),
              ...(emailChanged && !emailPassword ? [t('currentPasswordLabel')] : []),
            ]}
            tried={check.tried}
          />
          <Button type="submit" fullWidth size="lg" loading={savingAccount}>
            {t('saveChanges')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
