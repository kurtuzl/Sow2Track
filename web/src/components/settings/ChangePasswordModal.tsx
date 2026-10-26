import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal, ModalFooter } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { useLanguage } from '../../hooks/useLanguage'
import { friendlyAuthError, isWrongCurrentPassword } from '../../lib/authErrors'
import { useFormCheck } from '../../hooks/useFormCheck'

interface ChangePasswordModalProps {
  onClose: () => void
}

// Extracted from `AccountSettingsModal` into its own top-level Settings row —
// same Firebase reauthenticate-then-`updatePassword` logic, unchanged.
export function ChangePasswordModal({ onClose }: ChangePasswordModalProps) {
  const { changePassword } = useAuth()
  const { t } = useLanguage()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)
  // Empty boxes turn red on Save, each with its reason.
  const check = useFormCheck()
  const empty = (v: string) => !v && t('fillThisIn')

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault()
    if (!check.passes([empty(currentPassword), empty(newPassword), empty(confirmPassword)])) return
    if (newPassword.length < 8) {
      setPasswordError(t('authPasswordShort'))
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t('passwordsDoNotMatch'))
      return
    }
    setPasswordError(null)
    setChangingPassword(true)
    try {
      await changePassword(currentPassword, newPassword)
      toast.success(t('passwordChangedSuccess'))
      onClose()
    } catch (error) {
      setPasswordError(isWrongCurrentPassword(error) ? t('currentPasswordWrong') : friendlyAuthError(error, t))
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('changePassword')}>
      <form onSubmit={handleChangePassword} className="space-y-4 p-6" noValidate>
        <TextField
          label={t('currentPasswordLabel')}
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => {
            setCurrentPassword(e.target.value)
            setPasswordError(null)
          }}
          error={check.show(empty(currentPassword))}
        />
        <TextField
          label={t('newPasswordLabel')}
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value)
            setPasswordError(null)
          }}
          error={check.show(empty(newPassword))}
        />
        <TextField
          label={t('confirmNewPasswordLabel')}
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value)
            setPasswordError(null)
          }}
          error={passwordError ?? check.show(empty(confirmPassword))}
        />

        <ModalFooter>
          <Button type="submit" fullWidth size="lg" loading={changingPassword}>
            {t('changePassword')}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
