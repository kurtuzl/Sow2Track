/** Opened from a caretaker's details (Caretaker page → their task): the page
 *  shows "← Back to {name}", which reopens their details on that task. */
export interface BackToCaretaker {
  caretakerId: string
  name: string
  taskId: string
}

/** The Caretaker page's own link that opens a caretaker on a task (the one
 *  notifications use). */
export function caretakerReturnPath(back: BackToCaretaker): string {
  return `/caretaker?caretakerId=${encodeURIComponent(back.caretakerId)}&taskId=${encodeURIComponent(back.taskId)}`
}
