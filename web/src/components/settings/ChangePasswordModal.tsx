import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { friendlyAuthError } from '../../lib/authErrors'

interface ChangePasswordModalProps {
  onClose: () => void
}

// Extracted from `AccountSettingsModal` into its own top-level Settings row —
// same Firebase reauthenticate-then-`updatePassword` logic, unchanged.
export function ChangePasswordModal({ onClose }: ChangePasswordModalProps) {
  const { changePassword } = useAuth()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault()
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('All fields are required.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.')
      return
    }
    setPasswordError(null)
    setChangingPassword(true)
    try {
      await changePassword(currentPassword, newPassword)
      toast.success('Password changed successfully.')
      onClose()
    } catch (error) {
      setPasswordError(friendlyAuthError(error))
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Change Password">
      <form onSubmit={handleChangePassword} className="space-y-4 p-6" noValidate>
        <TextField
          label="Current Password"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => {
            setCurrentPassword(e.target.value)
            setPasswordError(null)
          }}
        />
        <TextField
          label="New Password"
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value)
            setPasswordError(null)
          }}
        />
        <TextField
          label="Confirm New Password"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value)
            setPasswordError(null)
          }}
          error={passwordError ?? undefined}
        />

        <Button type="submit" fullWidth size="lg" loading={changingPassword}>
          Change Password
        </Button>
      </form>
    </Modal>
  )
}
