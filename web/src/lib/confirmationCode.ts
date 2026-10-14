// Excludes visually-ambiguous characters (0/O, 1/I) so the code is easy to
// read back and retype correctly.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const CODE_DIGITS = '23456789'

// A fresh, random mixed-alphanumeric code for each permanent delete (a farm,
// or a sow / boar / cycle with records) — the Owner must type it back exactly
// to enable the Delete button. Guaranteed to contain at least one letter and
// one digit.
export function generateConfirmationCode(length = 6): string {
  const pick = (set: string) => set[Math.floor(Math.random() * set.length)]
  const all = CODE_LETTERS + CODE_DIGITS
  const chars = [pick(CODE_LETTERS), pick(CODE_DIGITS)]
  while (chars.length < length) chars.push(pick(all))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}
