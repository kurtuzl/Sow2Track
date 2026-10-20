// Shared look of a form field that needs fixing (see hooks/useFormCheck).

/** The red * after a required field's label (CSS only, so it isn't part
 *  of the label's text). */
export const REQUIRED_MARK = "after:ml-0.5 after:text-red-500 after:content-['*']"

/** A select / picker's border: red when it needs fixing. */
export function fieldBorder(error?: string | false | null): string {
  return error
    ? 'border-red-400 focus:border-transparent focus:ring-red-300'
    : 'border-neutral-300 focus:border-transparent focus:ring-emerald-500'
}

/** A form's <select>: the usual box, red when it needs fixing. */
export function selectClass(error?: string | false | null): string {
  return `block w-full rounded-xl border bg-white px-4 py-3 text-sm text-neutral-900 transition focus:outline-none focus:ring-2 ${fieldBorder(error)}`
}
