import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthShell } from '../../components/auth/AuthShell'
import { BrandMark } from '../../components/BrandMark'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { useAuth } from '../../hooks/useAuth'
import { friendlyAuthError } from '../../lib/authErrors'

interface LocationState {
  from?: { pathname: string }
}

export function LoginPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as LocationState | null)?.from?.pathname ?? '/sows'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
      toast.success('Welcome back!')
      navigate(from, { replace: true })
    } catch (error) {
      toast.error(friendlyAuthError(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <div className="mb-8 text-center">
        <BrandMark
          size={64}
          rounded="2xl"
          withWordmark={false}
          className="mx-auto mb-4"
        />
        <h1 className="text-2xl font-bold text-neutral-900">Welcome Back</h1>
        <p className="mt-1 text-sm text-neutral-500">Sign in to Sow2Track</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <TextField
          label="Email or Username"
          type="text"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@farm.com or username"
        />
        <TextField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          labelAccessory={
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-emerald-600 transition-colors hover:text-emerald-700"
            >
              Forgot Password?
            </Link>
          }
        />
        <Button type="submit" loading={submitting} fullWidth className="mt-2">
          Sign In
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-neutral-500">
        Don&apos;t have an account?{' '}
        <Link
          to="/signup"
          className="font-semibold text-emerald-600 hover:text-emerald-700"
        >
          Sign Up
        </Link>
      </p>
    </AuthShell>
  )
}
