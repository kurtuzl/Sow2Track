// Shared error-logging helper. Every controller endpoint's catch block was
// doing a raw `console.error(error)` — fine for a genuine bug, but when the
// error is Firestore's RESOURCE_EXHAUSTED (code 8, "Quota exceeded"), that
// prints a full multi-line stack trace, once per request, for every single
// endpoint that happens to touch Firestore while quota is exhausted — the
// notification scheduler's own cooldown (jobs/notificationScheduler.js) only
// covers its own background tick, not any of these per-request handlers.
//
// This does NOT swallow the error or change any response: every catch block
// using this still returns its own status code/body exactly as before. It
// only changes what gets printed to the server's own console for this one
// specific, already-diagnosed error class — every other error still logs in
// full, unchanged.
const FIRESTORE_RESOURCE_EXHAUSTED = 8;

const isQuotaExhausted = (error) => Boolean(error) && error.code === FIRESTORE_RESOURCE_EXHAUSTED;

/** Drop-in replacement for `console.error(error)` in a Firestore-touching
 *  catch block. Optional `context` is a short present-participle phrase
 *  (e.g. "loading tasks") used only in the concise quota-exhaustion message. */
const logFirestoreError = (error, context) => {
  if (isQuotaExhausted(error)) {
    console.warn(`Firestore quota exhausted${context ? ` while ${context}` : ""}.`);
    return;
  }
  console.error(error);
};

module.exports = { logFirestoreError, isQuotaExhausted };
