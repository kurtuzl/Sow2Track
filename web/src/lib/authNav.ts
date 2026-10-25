/** How deep each login screen is: going to a shallower one slides "back"
 *  (see AuthStage). */
export const AUTH_DEPTH: Record<string, number> = {
  '/login': 0,
  '/signup': 1,
  '/forgot-password': 1,
  '/account-rules': 2,
}
