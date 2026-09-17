import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import { useAuth } from '../../hooks/useAuth'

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

  const originalEmail = user?.email ?? ''
  const [name, setName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(originalEmail)
  const [emailPassword, setEmailPassword] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)

  const emailChanged = email.trim().toLowerCase() !== originalEmail.toLowerCase()

  async function handleSaveAccount(event: FormEvent) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.error('Name is required.')
      return
    }
    if (emailChanged && !emailPassword) {
      toast.error('Enter your current password to change your email.')
      return
    }

    setSavingAccount(true)
    try {
      if (trimmedName !== (user?.displayName ?? '')) {
        await updateDisplayName(trimmedName)
      }
      if (emailChanged) {
        await updateEmail(emailPassword, email)
        toast.success(
          'A verification link was sent to your new email. Your email address will update after you verify it.',
        )
        setEmail(originalEmail)
        setEmailPassword('')
      } else {
        toast.success('Account settings updated')
      }
      onClose()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not update your account.',
      )
    } finally {
      setSavingAccount(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="Account Settings">
      <form onSubmit={handleSaveAccount} className="space-y-4 p-6" noValidate>
        <TextField
          label="Full Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <TextField
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={
            emailChanged
              ? 'A verification link will be sent to this address — it only takes effect once you confirm it.'
              : undefined
          }
        />

        {emailChanged && (
          <TextField
            label="Current Password"
            type="password"
            autoComplete="current-password"
            required
            value={emailPassword}
            onChange={(e) => setEmailPassword(e.target.value)}
            hint="Required to confirm your email change."
          />
        )}

        <Button type="submit" fullWidth size="lg" loading={savingAccount}>
          Save Changes
        </Button>
      </form>
    </Modal>
  )
}
