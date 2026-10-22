/** A plain "looks like an email" check for the sign-in screens; Firebase
 *  still has the final say. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

/** The field's shake after a failed submit. Two identical animations take
 *  turns, so each new try replays it without remounting the field. */
export function shakeClass(error: string | undefined, tries: number): string {
  if (!error) return ''
  return tries % 2 ? 'auth-shake' : 'auth-shake-b'
}

/** Password strength for the sign-up meter: 1 weak, 2 fair, 3 strong. */
export function passwordStrength(password: string): 1 | 2 | 3 {
  const score = [
    password.length >= 6,
    password.length >= 10,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length
  return score <= 1 ? 1 : score <= 3 ? 2 : 3
}
