import { createContext, useContext } from 'react'

/** The login screens use the mockup's compact fields (40 px tall, 12 px
 *  labels); every other form keeps the regular size. */
export const CompactFieldsContext = createContext(false)
export const useCompactFields = () => useContext(CompactFieldsContext)
