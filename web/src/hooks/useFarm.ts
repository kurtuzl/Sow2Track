import { useContext } from 'react'
import { FarmContext, type FarmContextValue } from '../context/farm-context'

export function useFarm(): FarmContextValue {
  const ctx = useContext(FarmContext)
  if (!ctx) {
    throw new Error('useFarm must be used within a <FarmProvider>')
  }
  return ctx
}
