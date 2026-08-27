/** Roles recognised by the backend (backend/src/controllers/userController.js). */
export type UserRole = 'Owner' | 'Caretaker' | 'Admin'

/** Profile document stored by the backend in Firestore `users/{uid}`. */
export interface UserProfile {
  uid: string
  email: string
  displayName: string
  role: UserRole
}

/**
 * Lifecycle status shown as a badge on each sow card in the Figma prototype.
 * Slice 1 treats it as a label only — there is no gestation logic behind it and
 * every newly registered sow starts as "Open".
 */
export type SowStatus = 'Open' | 'In Gestation'

/**
 * A registered sow. Shape follows the Figma Make prototype's Sow Management
 * screen: tag ID, breed, weight, status. Gestation / farrowing fields belong to
 * later slices.
 */
export interface Sow {
  id: string
  tagId: string
  breed: string
  /** Weight in kg, entered as free text. May be empty. */
  weight: string
  status: SowStatus
  notes: string
  createdAt: string
}

/** Fields captured by the Add Sow form (Figma `AddSowModal`, single mode). */
export interface SowRegistrationInput {
  tagId: string
  breed: string
  weight: string
  notes: string
}
