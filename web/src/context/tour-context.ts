import { createContext } from 'react'

/** Opens the guided tour (Settings → Take the tour, Help & Support). */
export interface TourContextValue {
  openTour: () => void
}

export const TourContext = createContext<TourContextValue | null>(null)
