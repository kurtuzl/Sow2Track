import { createContext, useContext } from 'react'

/** How this login screen is moving right now (the card's slide), and whether
 *  it's the one leaving (drawn on top, without its own background photo). */
export const AuthViewContext = createContext<{ slide: string; leaving: boolean }>({ slide: '', leaving: false })
export const useAuthView = () => useContext(AuthViewContext)
