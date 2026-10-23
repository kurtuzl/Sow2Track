/** Where people reach the Sow2Track team when they can't get back in on
 *  their own (shown on the login help box and the "account disabled"
 *  message). The team answers from this inbox and fixes accounts on /admin. */
export const SUPPORT_EMAIL = 'sow2track.capstone@outlook.ph'

/** A phone number as people type it ("0917 123 4567", "+63 917-123-4567"):
 *  the same rule the server applies (userController.normalizePhone). */
export function isPhoneNumber(value: string): boolean {
  const trimmed = value.trim()
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return false
  const digits = trimmed.replace(/\D/g, '').length
  return digits >= 7 && digits <= 15
}

/** The Sow2Track team's support line (Help & Support), and how to dial it. */
export const SUPPORT_PHONE = '(02) 8888-6236'
export const SUPPORT_PHONE_TEL = '+63288886236'

/** Who made Sow2Track (About). */
export const MADE_BY = 'APA Technologies'
